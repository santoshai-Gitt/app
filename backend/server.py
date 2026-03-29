from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, Query
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, BeforeValidator
from typing import Optional, List, Annotated, Any
from datetime import datetime, timezone, timedelta, date
from bson import ObjectId
from pathlib import Path
from dateutil.relativedelta import relativedelta
import os
import logging
import bcrypt
import jwt
import io
import csv

ROOT_DIR = Path(__file__).parent
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

mongo_url = os.environ['MONGO_URL']
motor_client = AsyncIOMotorClient(mongo_url)
db = motor_client[os.environ['DB_NAME']]

JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS = 24

app = FastAPI(title="Insurance Portal API")
api_router = APIRouter(prefix="/api")

FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:3000")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_URL, "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── PyObjectId & BaseDocument ─────────────────────────────────
def validate_object_id(v: Any) -> str:
    if isinstance(v, ObjectId):
        return str(v)
    if isinstance(v, str) and ObjectId.is_valid(v):
        return v
    raise ValueError(f"Invalid ObjectId: {v}")

PyObjectId = Annotated[str, BeforeValidator(validate_object_id)]

class BaseDocument(BaseModel):
    id: Optional[PyObjectId] = Field(None, alias="_id")
    model_config = {"populate_by_name": True}

    def to_mongo(self) -> dict:
        d = self.model_dump(by_alias=True, exclude_none=True)
        if "_id" in d:
            if d["_id"] is None:
                del d["_id"]
            elif isinstance(d["_id"], str) and ObjectId.is_valid(d["_id"]):
                d["_id"] = ObjectId(d["_id"])
        return d

    @classmethod
    def from_mongo(cls, doc: dict):
        if doc is None:
            return None
        doc = dict(doc)
        if "_id" in doc:
            doc["_id"] = str(doc["_id"])
        return cls(**doc)

# ── Auth Helpers ──────────────────────────────────────────────
def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")

def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))

def get_jwt_secret() -> str:
    return os.environ["JWT_SECRET"]

def create_access_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id, "email": email, "type": "access",
        "exp": datetime.now(timezone.utc) + timedelta(hours=ACCESS_TOKEN_EXPIRE_HOURS)
    }
    return jwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)

async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    # Decode JWT — keep HTTPException out of the generic except block
    try:
        payload = jwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

    if payload.get("type") != "access":
        raise HTTPException(status_code=401, detail="Invalid token type")

    try:
        user = await db.users.find_one({"_id": ObjectId(payload["sub"])})
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token payload")

    if not user:
        raise HTTPException(status_code=401, detail="User not found")

    user["_id"] = str(user["_id"])
    user.pop("password_hash", None)
    return user

async def require_admin(current_user: dict = Depends(get_current_user)) -> dict:
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user

# ── Utility Functions ─────────────────────────────────────────
def calculate_age(dob_str: str) -> Optional[int]:
    try:
        dob = datetime.strptime(dob_str, "%Y-%m-%d").date()
        today = date.today()
        return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
    except Exception:
        return None

def calculate_next_payment_date(start_date_str: str, payment_mode: str) -> Optional[str]:
    try:
        start = datetime.strptime(start_date_str, "%Y-%m-%d").date()
        today = date.today()
        intervals = {
            "Monthly": relativedelta(months=1),
            "Quarterly": relativedelta(months=3),
            "Half-Yearly": relativedelta(months=6),
            "Yearly": relativedelta(years=1),
        }
        interval = intervals.get(payment_mode, relativedelta(months=1))
        next_date = start
        while next_date <= today:
            next_date = next_date + interval
        return next_date.strftime("%Y-%m-%d")
    except Exception as e:
        logger.error(f"Next payment calc error: {e}")
        return None

def format_customer_name(customer: dict) -> str:
    if not customer:
        return "Unknown"
    parts = [customer.get("first_name", ""), customer.get("middle_name", ""), customer.get("last_name", "")]
    return " ".join(p for p in parts if p).strip()

# ── Request Models ────────────────────────────────────────────
class LoginRequest(BaseModel):
    email: str
    password: str

class AgentCreateRequest(BaseModel):
    email: str
    password: str
    first_name: str
    middle_name: Optional[str] = None
    last_name: str
    mobile: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    pincode: Optional[str] = None
    dob: Optional[str] = None
    gender: Optional[str] = None
    reference_details: Optional[str] = None
    notes: Optional[str] = None

class AgentUpdateRequest(BaseModel):
    email: Optional[str] = None
    password: Optional[str] = None
    first_name: Optional[str] = None
    middle_name: Optional[str] = None
    last_name: Optional[str] = None
    mobile: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    pincode: Optional[str] = None
    dob: Optional[str] = None
    gender: Optional[str] = None
    reference_details: Optional[str] = None
    notes: Optional[str] = None
    is_active: Optional[bool] = None

class ProfileUpdateRequest(BaseModel):
    first_name: Optional[str] = None
    middle_name: Optional[str] = None
    last_name: Optional[str] = None
    mobile: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    pincode: Optional[str] = None
    dob: Optional[str] = None
    gender: Optional[str] = None
    reference_details: Optional[str] = None
    notes: Optional[str] = None

class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str

class CustomerCreateRequest(BaseModel):
    first_name: str
    middle_name: Optional[str] = None
    last_name: str
    mobile: str
    email: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    pincode: Optional[str] = None
    dob: Optional[str] = None
    gender: Optional[str] = None
    reference: Optional[str] = None
    notes: Optional[str] = None

class LifePolicyCreateRequest(BaseModel):
    customer_id: str
    provider: str
    plan_name: str
    policy_number: str
    start_date: str
    term: Optional[int] = None
    premium: float
    payment_mode: str
    maturity_date: Optional[str] = None
    client_id: Optional[str] = None
    sum_assured: float
    nominee_name: Optional[str] = None
    nominee_dob: Optional[str] = None
    nominee_relationship: Optional[str] = None

class HealthPolicyCreateRequest(BaseModel):
    customer_id: str
    provider: str
    plan_name: str
    policy_number: str
    start_date: str
    premium: float
    payment_mode: str
    insurance_id: Optional[str] = None
    sum_assured: float
    policy_type: str
    pan: Optional[str] = None
    mobile: Optional[str] = None
    email: Optional[str] = None

# ── AUTH ROUTES ───────────────────────────────────────────────
@api_router.post("/auth/login")
async def login(request: LoginRequest, response: Response):
    email = request.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(request.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not user.get("is_active", True):
        raise HTTPException(status_code=403, detail="Account is deactivated")
    user_id = str(user["_id"])
    token = create_access_token(user_id, email)
    # Keep cookie for backward compat but primary auth now uses Authorization header
    response.set_cookie(
        key="access_token", value=token,
        httponly=True, secure=False, samesite="lax",
        max_age=86400, path="/"
    )
    user["_id"] = user_id
    user.pop("password_hash", None)
    user["token"] = token   # Include token in response for localStorage storage
    return user

@api_router.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie(key="access_token", path="/")
    return {"message": "Logged out successfully"}

@api_router.get("/auth/me")
async def get_me(current_user: dict = Depends(get_current_user)):
    return current_user

@api_router.post("/auth/change-password")
async def change_password(req: ChangePasswordRequest, current_user: dict = Depends(get_current_user)):
    if len(req.new_password) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters")
    user = await db.users.find_one({"_id": ObjectId(current_user["_id"])})
    if not verify_password(req.current_password, user.get("password_hash", "")):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    await db.users.update_one({"_id": ObjectId(current_user["_id"])}, {"$set": {"password_hash": hash_password(req.new_password)}})
    return {"message": "Password changed successfully"}

# ── PROFILE ROUTES ────────────────────────────────────────────
@api_router.get("/profile")
async def get_profile(current_user: dict = Depends(get_current_user)):
    user = await db.users.find_one({"_id": ObjectId(current_user["_id"])}, {"password_hash": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user["_id"] = str(user["_id"])
    return user

@api_router.put("/profile")
async def update_profile(req: ProfileUpdateRequest, current_user: dict = Depends(get_current_user)):
    update_data = req.model_dump(exclude_none=True)
    if update_data.get("dob"):
        update_data["age"] = calculate_age(update_data["dob"])
    await db.users.update_one({"_id": ObjectId(current_user["_id"])}, {"$set": update_data})
    updated = await db.users.find_one({"_id": ObjectId(current_user["_id"])}, {"password_hash": 0})
    updated["_id"] = str(updated["_id"])
    return updated

# ── AGENT ROUTES (Admin only) ─────────────────────────────────
@api_router.get("/agents")
async def list_agents(search: Optional[str] = None, city: Optional[str] = None, current_user: dict = Depends(require_admin)):
    query = {"role": "agent"}
    if city:
        query["city"] = {"$regex": city, "$options": "i"}
    agents = await db.users.find(query, {"password_hash": 0}).to_list(None)
    result = []
    for a in agents:
        a["_id"] = str(a["_id"])
        if search:
            searchable = f"{a.get('first_name','')} {a.get('last_name','')} {a.get('email','')} {a.get('mobile','')}".lower()
            if search.lower() not in searchable:
                continue
        a["customer_count"] = await db.customers.count_documents({"agent_id": a["_id"]})
        result.append(a)
    return result

@api_router.post("/agents")
async def create_agent(req: AgentCreateRequest, current_user: dict = Depends(require_admin)):
    email = req.email.lower().strip()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    age = calculate_age(req.dob) if req.dob else None
    doc = {
        "email": email, "password_hash": hash_password(req.password), "role": "agent",
        "first_name": req.first_name, "middle_name": req.middle_name, "last_name": req.last_name,
        "mobile": req.mobile, "address": req.address, "city": req.city, "pincode": req.pincode,
        "dob": req.dob, "gender": req.gender, "age": age,
        "reference_details": req.reference_details, "notes": req.notes,
        "is_active": True, "created_at": datetime.now(timezone.utc).isoformat(), "created_by": current_user["_id"],
    }
    result = await db.users.insert_one(doc)
    doc["_id"] = str(result.inserted_id)
    doc.pop("password_hash", None)
    return doc

@api_router.get("/agents/{agent_id}")
async def get_agent(agent_id: str, current_user: dict = Depends(require_admin)):
    agent = await db.users.find_one({"_id": ObjectId(agent_id), "role": "agent"}, {"password_hash": 0})
    if not agent:
        raise HTTPException(status_code=404, detail="Agent not found")
    agent["_id"] = str(agent["_id"])
    return agent

@api_router.put("/agents/{agent_id}")
async def update_agent(agent_id: str, req: AgentUpdateRequest, current_user: dict = Depends(require_admin)):
    if not await db.users.find_one({"_id": ObjectId(agent_id), "role": "agent"}):
        raise HTTPException(status_code=404, detail="Agent not found")
    update_data = req.model_dump(exclude_none=True)
    if update_data.get("dob"):
        update_data["age"] = calculate_age(update_data["dob"])
    # Hash password if provided by admin
    if update_data.get("password"):
        update_data["password_hash"] = hash_password(update_data.pop("password"))
    await db.users.update_one({"_id": ObjectId(agent_id)}, {"$set": update_data})
    updated = await db.users.find_one({"_id": ObjectId(agent_id)}, {"password_hash": 0})
    updated["_id"] = str(updated["_id"])
    return updated

@api_router.delete("/agents/{agent_id}")
async def delete_agent(agent_id: str, current_user: dict = Depends(require_admin)):
    result = await db.users.delete_one({"_id": ObjectId(agent_id), "role": "agent"})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Agent not found")
    return {"message": "Agent deleted"}

# ── CUSTOMER ROUTES ───────────────────────────────────────────
@api_router.get("/customers")
async def list_customers(search: Optional[str] = None, mobile: Optional[str] = None, city: Optional[str] = None, current_user: dict = Depends(get_current_user)):
    query = {}
    if current_user["role"] != "admin":
        query["agent_id"] = current_user["_id"]
    if mobile:
        query["mobile"] = {"$regex": mobile, "$options": "i"}
    if city:
        query["city"] = {"$regex": city, "$options": "i"}
    customers = await db.customers.find(query).to_list(None)
    result = []
    for c in customers:
        c["_id"] = str(c["_id"])
        if search:
            searchable = f"{c.get('first_name','')} {c.get('middle_name','')} {c.get('last_name','')}".lower()
            if search.lower() not in searchable:
                continue
        result.append(c)
    return result

@api_router.post("/customers")
async def create_customer(req: CustomerCreateRequest, current_user: dict = Depends(get_current_user)):
    age = calculate_age(req.dob) if req.dob else None
    doc = {
        "agent_id": current_user["_id"], "first_name": req.first_name, "middle_name": req.middle_name,
        "last_name": req.last_name, "mobile": req.mobile, "email": req.email,
        "address": req.address, "city": req.city, "pincode": req.pincode,
        "dob": req.dob, "age": age, "gender": req.gender, "reference": req.reference,
        "notes": req.notes, "created_at": datetime.now(timezone.utc).isoformat(),
    }
    result = await db.customers.insert_one(doc)
    doc["_id"] = str(result.inserted_id)
    return doc

@api_router.get("/customers/{customer_id}")
async def get_customer(customer_id: str, current_user: dict = Depends(get_current_user)):
    query = {"_id": ObjectId(customer_id)}
    if current_user["role"] != "admin":
        query["agent_id"] = current_user["_id"]
    customer = await db.customers.find_one(query)
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    customer["_id"] = str(customer["_id"])
    return customer

@api_router.put("/customers/{customer_id}")
async def update_customer(customer_id: str, req: CustomerCreateRequest, current_user: dict = Depends(get_current_user)):
    query = {"_id": ObjectId(customer_id)}
    if current_user["role"] != "admin":
        query["agent_id"] = current_user["_id"]
    if not await db.customers.find_one(query):
        raise HTTPException(status_code=404, detail="Customer not found")
    update_data = req.model_dump(exclude_none=True)
    if update_data.get("dob"):
        update_data["age"] = calculate_age(update_data["dob"])
    await db.customers.update_one({"_id": ObjectId(customer_id)}, {"$set": update_data})
    updated = await db.customers.find_one({"_id": ObjectId(customer_id)})
    updated["_id"] = str(updated["_id"])
    return updated

@api_router.delete("/customers/{customer_id}")
async def delete_customer(customer_id: str, current_user: dict = Depends(get_current_user)):
    query = {"_id": ObjectId(customer_id)}
    if current_user["role"] != "admin":
        query["agent_id"] = current_user["_id"]
    result = await db.customers.delete_one(query)
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Customer not found")
    return {"message": "Customer deleted"}

# ── LIFE POLICY ROUTES ────────────────────────────────────────
@api_router.get("/life-policies")
async def list_life_policies(provider: Optional[str] = None, payment_mode: Optional[str] = None, customer_name: Optional[str] = None, current_user: dict = Depends(get_current_user)):
    query = {}
    if current_user["role"] != "admin":
        query["agent_id"] = current_user["_id"]
    if provider:
        query["provider"] = {"$regex": provider, "$options": "i"}
    if payment_mode:
        query["payment_mode"] = payment_mode
    policies = await db.life_policies.find(query).to_list(None)
    result = []
    for p in policies:
        p["_id"] = str(p["_id"])
        try:
            customer = await db.customers.find_one({"_id": ObjectId(p["customer_id"])})
            p["customer_name"] = format_customer_name(customer)
        except Exception:
            p["customer_name"] = "Unknown"
        if customer_name and customer_name.lower() not in p["customer_name"].lower():
            continue
        result.append(p)
    return result

@api_router.post("/life-policies")
async def create_life_policy(req: LifePolicyCreateRequest, current_user: dict = Depends(get_current_user)):
    query = {"_id": ObjectId(req.customer_id)}
    if current_user["role"] != "admin":
        query["agent_id"] = current_user["_id"]
    customer = await db.customers.find_one(query)
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    next_payment_date = calculate_next_payment_date(req.start_date, req.payment_mode)
    agent_id = current_user["_id"] if current_user["role"] != "admin" else str(customer.get("agent_id", current_user["_id"]))
    doc = {
        "customer_id": req.customer_id, "agent_id": agent_id,
        "provider": req.provider, "plan_name": req.plan_name, "policy_number": req.policy_number,
        "start_date": req.start_date, "term": req.term, "premium": req.premium,
        "payment_mode": req.payment_mode, "maturity_date": req.maturity_date,
        "client_id": req.client_id, "sum_assured": req.sum_assured,
        "nominee_name": req.nominee_name, "nominee_dob": req.nominee_dob,
        "nominee_relationship": req.nominee_relationship, "next_payment_date": next_payment_date,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    result = await db.life_policies.insert_one(doc)
    doc["_id"] = str(result.inserted_id)
    return doc

@api_router.get("/life-policies/{policy_id}")
async def get_life_policy(policy_id: str, current_user: dict = Depends(get_current_user)):
    query = {"_id": ObjectId(policy_id)}
    if current_user["role"] != "admin":
        query["agent_id"] = current_user["_id"]
    policy = await db.life_policies.find_one(query)
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")
    policy["_id"] = str(policy["_id"])
    return policy

@api_router.put("/life-policies/{policy_id}")
async def update_life_policy(policy_id: str, req: LifePolicyCreateRequest, current_user: dict = Depends(get_current_user)):
    query = {"_id": ObjectId(policy_id)}
    if current_user["role"] != "admin":
        query["agent_id"] = current_user["_id"]
    if not await db.life_policies.find_one(query):
        raise HTTPException(status_code=404, detail="Policy not found")
    update_data = req.model_dump(exclude_none=True)
    update_data["next_payment_date"] = calculate_next_payment_date(req.start_date, req.payment_mode)
    await db.life_policies.update_one({"_id": ObjectId(policy_id)}, {"$set": update_data})
    updated = await db.life_policies.find_one({"_id": ObjectId(policy_id)})
    updated["_id"] = str(updated["_id"])
    return updated

@api_router.delete("/life-policies/{policy_id}")
async def delete_life_policy(policy_id: str, current_user: dict = Depends(get_current_user)):
    query = {"_id": ObjectId(policy_id)}
    if current_user["role"] != "admin":
        query["agent_id"] = current_user["_id"]
    result = await db.life_policies.delete_one(query)
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Policy not found")
    return {"message": "Policy deleted"}

# ── HEALTH POLICY ROUTES ──────────────────────────────────────
@api_router.get("/health-policies")
async def list_health_policies(provider: Optional[str] = None, payment_mode: Optional[str] = None, customer_name: Optional[str] = None, current_user: dict = Depends(get_current_user)):
    query = {}
    if current_user["role"] != "admin":
        query["agent_id"] = current_user["_id"]
    if provider:
        query["provider"] = {"$regex": provider, "$options": "i"}
    if payment_mode:
        query["payment_mode"] = payment_mode
    policies = await db.health_policies.find(query).to_list(None)
    result = []
    for p in policies:
        p["_id"] = str(p["_id"])
        try:
            customer = await db.customers.find_one({"_id": ObjectId(p["customer_id"])})
            p["customer_name"] = format_customer_name(customer)
        except Exception:
            p["customer_name"] = "Unknown"
        if customer_name and customer_name.lower() not in p["customer_name"].lower():
            continue
        result.append(p)
    return result

@api_router.post("/health-policies")
async def create_health_policy(req: HealthPolicyCreateRequest, current_user: dict = Depends(get_current_user)):
    query = {"_id": ObjectId(req.customer_id)}
    if current_user["role"] != "admin":
        query["agent_id"] = current_user["_id"]
    customer = await db.customers.find_one(query)
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    next_payment_date = calculate_next_payment_date(req.start_date, req.payment_mode)
    agent_id = current_user["_id"] if current_user["role"] != "admin" else str(customer.get("agent_id", current_user["_id"]))
    doc = {
        "customer_id": req.customer_id, "agent_id": agent_id,
        "provider": req.provider, "plan_name": req.plan_name, "policy_number": req.policy_number,
        "start_date": req.start_date, "premium": req.premium, "payment_mode": req.payment_mode,
        "insurance_id": req.insurance_id, "sum_assured": req.sum_assured,
        "policy_type": req.policy_type, "pan": req.pan, "mobile": req.mobile, "email": req.email,
        "next_payment_date": next_payment_date, "created_at": datetime.now(timezone.utc).isoformat(),
    }
    result = await db.health_policies.insert_one(doc)
    doc["_id"] = str(result.inserted_id)
    return doc

@api_router.get("/health-policies/{policy_id}")
async def get_health_policy(policy_id: str, current_user: dict = Depends(get_current_user)):
    query = {"_id": ObjectId(policy_id)}
    if current_user["role"] != "admin":
        query["agent_id"] = current_user["_id"]
    policy = await db.health_policies.find_one(query)
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")
    policy["_id"] = str(policy["_id"])
    return policy

@api_router.put("/health-policies/{policy_id}")
async def update_health_policy(policy_id: str, req: HealthPolicyCreateRequest, current_user: dict = Depends(get_current_user)):
    query = {"_id": ObjectId(policy_id)}
    if current_user["role"] != "admin":
        query["agent_id"] = current_user["_id"]
    if not await db.health_policies.find_one(query):
        raise HTTPException(status_code=404, detail="Policy not found")
    update_data = req.model_dump(exclude_none=True)
    update_data["next_payment_date"] = calculate_next_payment_date(req.start_date, req.payment_mode)
    await db.health_policies.update_one({"_id": ObjectId(policy_id)}, {"$set": update_data})
    updated = await db.health_policies.find_one({"_id": ObjectId(policy_id)})
    updated["_id"] = str(updated["_id"])
    return updated

@api_router.delete("/health-policies/{policy_id}")
async def delete_health_policy(policy_id: str, current_user: dict = Depends(get_current_user)):
    query = {"_id": ObjectId(policy_id)}
    if current_user["role"] != "admin":
        query["agent_id"] = current_user["_id"]
    result = await db.health_policies.delete_one(query)
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Policy not found")
    return {"message": "Policy deleted"}

# ── DASHBOARD ROUTES ──────────────────────────────────────────
@api_router.get("/dashboard/stats")
async def get_dashboard_stats(current_user: dict = Depends(get_current_user)):
    is_admin = current_user["role"] == "admin"
    policy_filter = {} if is_admin else {"agent_id": current_user["_id"]}
    total_agents = await db.users.count_documents({"role": "agent", "is_active": True}) if is_admin else None
    total_customers = await db.customers.count_documents(policy_filter if not is_admin else {})
    total_life = await db.life_policies.count_documents(policy_filter)
    total_health = await db.health_policies.count_documents(policy_filter)
    today = date.today()
    today_str = today.strftime("%Y-%m-%d")
    end_str = (today + timedelta(days=30)).strftime("%Y-%m-%d")
    upcoming_life = await db.life_policies.count_documents({**policy_filter, "next_payment_date": {"$gte": today_str, "$lte": end_str}})
    upcoming_health = await db.health_policies.count_documents({**policy_filter, "next_payment_date": {"$gte": today_str, "$lte": end_str}})
    return {
        "total_agents": total_agents, "total_customers": total_customers,
        "total_life_policies": total_life, "total_health_policies": total_health,
        "upcoming_payments_30d": upcoming_life + upcoming_health,
    }

@api_router.get("/dashboard/charts")
async def get_dashboard_charts(current_user: dict = Depends(get_current_user)):
    is_admin = current_user["role"] == "admin"
    policy_filter = {} if is_admin else {"agent_id": current_user["_id"]}
    customers_per_agent = []
    if is_admin:
        agents = await db.users.find({"role": "agent"}, {"first_name": 1, "last_name": 1}).to_list(None)
        for agent in agents:
            aid = str(agent["_id"])
            count = await db.customers.count_documents({"agent_id": aid})
            customers_per_agent.append({"name": f"{agent.get('first_name','')} {agent.get('last_name','')}".strip(), "customers": count})
    today = date.today()
    today_str = today.strftime("%Y-%m-%d")
    end_str = (today + timedelta(days=30)).strftime("%Y-%m-%d")
    life_due = await db.life_policies.find({**policy_filter, "next_payment_date": {"$gte": today_str, "$lte": end_str}}).to_list(None)
    health_due = await db.health_policies.find({**policy_filter, "next_payment_date": {"$gte": today_str, "$lte": end_str}}).to_list(None)
    payments_by_date: dict = {}
    for p in life_due:
        d = p.get("next_payment_date", "")
        if d not in payments_by_date:
            payments_by_date[d] = {"date": d, "life": 0, "health": 0, "total": 0}
        payments_by_date[d]["life"] += 1
        payments_by_date[d]["total"] += 1
    for p in health_due:
        d = p.get("next_payment_date", "")
        if d not in payments_by_date:
            payments_by_date[d] = {"date": d, "life": 0, "health": 0, "total": 0}
        payments_by_date[d]["health"] += 1
        payments_by_date[d]["total"] += 1
    return {"customers_per_agent": customers_per_agent, "payments_by_date": sorted(payments_by_date.values(), key=lambda x: x["date"])}

# ── REPORTS ROUTES ────────────────────────────────────────────
async def build_report_data(current_user, provider=None, customer_name=None, payment_due_from=None, payment_due_to=None, policy_type=None, payment_mode=None):
    base_filter = {} if current_user["role"] == "admin" else {"agent_id": current_user["_id"]}
    if provider:
        base_filter["provider"] = {"$regex": provider, "$options": "i"}
    if payment_mode:
        base_filter["payment_mode"] = payment_mode
    if payment_due_from or payment_due_to:
        df = {}
        if payment_due_from:
            df["$gte"] = payment_due_from
        if payment_due_to:
            df["$lte"] = payment_due_to
        base_filter["next_payment_date"] = df
    results = []
    if not policy_type or policy_type == "life":
        for p in await db.life_policies.find(base_filter).to_list(None):
            try:
                customer = await db.customers.find_one({"_id": ObjectId(p["customer_id"])})
                cname = format_customer_name(customer)
            except Exception:
                cname = "Unknown"
            if customer_name and customer_name.lower() not in cname.lower():
                continue
            results.append({"policy_type": "Life", "provider": p.get("provider"), "plan_name": p.get("plan_name"), "policy_number": p.get("policy_number"), "customer_name": cname, "premium": p.get("premium"), "payment_mode": p.get("payment_mode"), "next_payment_date": p.get("next_payment_date"), "sum_assured": p.get("sum_assured"), "start_date": p.get("start_date"), "maturity_date": p.get("maturity_date"), "policy_subtype": None})
    if not policy_type or policy_type == "health":
        for p in await db.health_policies.find(base_filter).to_list(None):
            try:
                customer = await db.customers.find_one({"_id": ObjectId(p["customer_id"])})
                cname = format_customer_name(customer)
            except Exception:
                cname = "Unknown"
            if customer_name and customer_name.lower() not in cname.lower():
                continue
            results.append({"policy_type": "Health", "provider": p.get("provider"), "plan_name": p.get("plan_name"), "policy_number": p.get("policy_number"), "customer_name": cname, "premium": p.get("premium"), "payment_mode": p.get("payment_mode"), "next_payment_date": p.get("next_payment_date"), "sum_assured": p.get("sum_assured"), "start_date": p.get("start_date"), "maturity_date": None, "policy_subtype": p.get("policy_type")})
    return results

@api_router.get("/reports/policies")
async def get_policy_report(provider: Optional[str] = None, customer_name: Optional[str] = None, payment_due_from: Optional[str] = None, payment_due_to: Optional[str] = None, policy_type: Optional[str] = None, payment_mode: Optional[str] = None, current_user: dict = Depends(get_current_user)):
    return await build_report_data(current_user, provider, customer_name, payment_due_from, payment_due_to, policy_type, payment_mode)

@api_router.get("/reports/export")
async def export_report_csv(provider: Optional[str] = None, customer_name: Optional[str] = None, payment_due_from: Optional[str] = None, payment_due_to: Optional[str] = None, policy_type: Optional[str] = None, payment_mode: Optional[str] = None, current_user: dict = Depends(get_current_user)):
    results = await build_report_data(current_user, provider, customer_name, payment_due_from, payment_due_to, policy_type, payment_mode)
    output = io.StringIO()
    fieldnames = ["policy_type", "provider", "plan_name", "policy_number", "customer_name", "premium", "payment_mode", "next_payment_date", "sum_assured", "start_date", "maturity_date", "policy_subtype"]
    writer = csv.DictWriter(output, fieldnames=fieldnames, extrasaction="ignore")
    writer.writeheader()
    writer.writerows(results)
    output.seek(0)
    return StreamingResponse(io.BytesIO(output.getvalue().encode()), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=policies_report.csv"})

# ── NOTIFICATIONS ROUTES ──────────────────────────────────────
async def generate_notifications(current_user: dict) -> list:
    notifications = []
    today = date.today()
    policy_filter = {} if current_user["role"] == "admin" else {"agent_id": current_user["_id"]}
    user_id = current_user["_id"]
    read_docs = await db.read_notifications.find({"user_id": user_id}).to_list(None)
    read_ids = {doc["notification_id"] for doc in read_docs}

    async def get_cname(customer_id):
        try:
            c = await db.customers.find_one({"_id": ObjectId(customer_id)})
            return format_customer_name(c)
        except Exception:
            return "Unknown"

    for policy in await db.life_policies.find(policy_filter).to_list(None):
        pid = str(policy["_id"])
        cname = await get_cname(policy["customer_id"])
        if policy.get("next_payment_date"):
            try:
                nxt = datetime.strptime(policy["next_payment_date"], "%Y-%m-%d").date()
                days = (nxt - today).days
                for threshold in [7, 15, 30]:
                    if 0 <= days <= threshold:
                        nid = f"life_renewal_{pid}_{threshold}"
                        notifications.append({"id": nid, "type": "renewal", "policy_type": "Life", "customer_name": cname, "policy_number": policy.get("policy_number", ""), "days_until": days, "date": policy["next_payment_date"], "is_read": nid in read_ids, "message": f"Life policy renewal due in {days} day{'s' if days != 1 else ''}", "threshold": threshold})
                        break
            except Exception:
                pass
        if policy.get("maturity_date"):
            try:
                mat = datetime.strptime(policy["maturity_date"], "%Y-%m-%d").date()
                days = (mat - today).days
                if 0 <= days <= 30:
                    nid = f"life_expiry_{pid}"
                    notifications.append({"id": nid, "type": "expiry", "policy_type": "Life", "customer_name": cname, "policy_number": policy.get("policy_number", ""), "days_until": days, "date": policy["maturity_date"], "is_read": nid in read_ids, "message": f"Life policy expiring in {days} day{'s' if days != 1 else ''}", "threshold": 30})
            except Exception:
                pass

    for policy in await db.health_policies.find(policy_filter).to_list(None):
        pid = str(policy["_id"])
        cname = await get_cname(policy["customer_id"])
        if policy.get("next_payment_date"):
            try:
                nxt = datetime.strptime(policy["next_payment_date"], "%Y-%m-%d").date()
                days = (nxt - today).days
                for threshold in [7, 15, 30]:
                    if 0 <= days <= threshold:
                        nid = f"health_renewal_{pid}_{threshold}"
                        notifications.append({"id": nid, "type": "renewal", "policy_type": "Health", "customer_name": cname, "policy_number": policy.get("policy_number", ""), "days_until": days, "date": policy["next_payment_date"], "is_read": nid in read_ids, "message": f"Health policy renewal due in {days} day{'s' if days != 1 else ''}", "threshold": threshold})
                        break
            except Exception:
                pass

    notifications.sort(key=lambda x: x["days_until"])
    return notifications

@api_router.get("/notifications")
async def get_notifications(current_user: dict = Depends(get_current_user)):
    return await generate_notifications(current_user)

@api_router.put("/notifications/mark-all-read")
async def mark_all_notifications_read(current_user: dict = Depends(get_current_user)):
    notifications = await generate_notifications(current_user)
    for notif in notifications:
        await db.read_notifications.update_one({"user_id": current_user["_id"], "notification_id": notif["id"]}, {"$set": {"user_id": current_user["_id"], "notification_id": notif["id"], "read_at": datetime.now(timezone.utc).isoformat()}}, upsert=True)
    return {"message": "All notifications marked as read"}

@api_router.put("/notifications/{notification_id}/read")
async def mark_notification_read(notification_id: str, current_user: dict = Depends(get_current_user)):
    await db.read_notifications.update_one({"user_id": current_user["_id"], "notification_id": notification_id}, {"$set": {"user_id": current_user["_id"], "notification_id": notification_id, "read_at": datetime.now(timezone.utc).isoformat()}}, upsert=True)
    return {"message": "Notification marked as read"}

# ── SEED ROUTE ────────────────────────────────────────────────
@api_router.post("/seed")
async def seed_sample_data():
    """Populate DB with sample agents, customers, and policies. Idempotent — skips if already seeded."""
    if await db.users.find_one({"email": "raj.sharma@insurance.com"}):
        return {"message": "Sample data already exists. Skipped.", "skipped": True}

    today = date.today()

    def npd(days_ahead: int) -> str:
        return (today + timedelta(days=days_ahead)).strftime("%Y-%m-%d")

    # ── 3 Agents ──────────────────────────────────────────────
    agents_raw = [
        {"email": "raj.sharma@insurance.com", "first_name": "Raj", "last_name": "Sharma",
         "mobile": "9876543210", "city": "Mumbai", "gender": "Male",
         "dob": "1985-06-15", "address": "12, Andheri West", "pincode": "400053"},
        {"email": "priya.patel@insurance.com", "first_name": "Priya", "last_name": "Patel",
         "mobile": "9876543211", "city": "Ahmedabad", "gender": "Female",
         "dob": "1990-03-22", "address": "45, Navrangpura", "pincode": "380009"},
        {"email": "amit.verma@insurance.com", "first_name": "Amit", "last_name": "Verma",
         "mobile": "9876543212", "city": "Delhi", "gender": "Male",
         "dob": "1988-11-10", "address": "78, Saket", "pincode": "110017"},
    ]
    agent_ids = []
    for a in agents_raw:
        doc = {
            "email": a["email"], "password_hash": hash_password("Agent@123"), "role": "agent",
            "first_name": a["first_name"], "middle_name": None, "last_name": a["last_name"],
            "mobile": a["mobile"], "city": a["city"], "gender": a["gender"], "dob": a["dob"],
            "age": calculate_age(a["dob"]), "address": a["address"], "pincode": a["pincode"],
            "is_active": True, "created_at": datetime.now(timezone.utc).isoformat(),
        }
        r = await db.users.insert_one(doc)
        agent_ids.append(str(r.inserted_id))

    # ── 15 Customers (5 per agent) ────────────────────────────
    customers_raw = [
        # Raj's customers
        {"fn": "Vikram",  "ln": "Singh",     "mob": "9111234567", "email": "vikram.singh@gmail.com",   "city": "Mumbai",    "dob": "1982-04-10", "g": "Male",   "addr": "23, Bandra",          "pin": "400050"},
        {"fn": "Sunita",  "ln": "Mehta",     "mob": "9111234568", "email": "sunita.mehta@gmail.com",   "city": "Mumbai",    "dob": "1975-09-20", "g": "Female", "addr": "56, Borivali",         "pin": "400091"},
        {"fn": "Rahul",   "ln": "Joshi",     "mob": "9111234569", "email": None,                       "city": "Pune",      "dob": "1990-12-05", "g": "Male",   "addr": "11, Koregaon Park",   "pin": "411001"},
        {"fn": "Anita",   "ln": "Desai",     "mob": "9111234570", "email": None,                       "city": "Mumbai",    "dob": "1968-07-14", "g": "Female", "addr": "88, Dadar",            "pin": "400028"},
        {"fn": "Sanjay",  "ln": "Gupta",     "mob": "9111234571", "email": None,                       "city": "Thane",     "dob": "1979-02-28", "g": "Male",   "addr": "33, Ghodbunder Rd",   "pin": "400601"},
        # Priya's customers
        {"fn": "Kavya",   "ln": "Shah",      "mob": "9222345678", "email": "kavya.shah@gmail.com",     "city": "Ahmedabad", "dob": "1995-05-18", "g": "Female", "addr": "17, Vastrapur",        "pin": "380054"},
        {"fn": "Nilesh",  "ln": "Patel",     "mob": "9222345679", "email": None,                       "city": "Surat",     "dob": "1983-08-30", "g": "Male",   "addr": "42, Vesu",             "pin": "395007"},
        {"fn": "Hiral",   "ln": "Jain",      "mob": "9222345680", "email": None,                       "city": "Ahmedabad", "dob": "1970-11-25", "g": "Female", "addr": "9, Navrangpura",       "pin": "380009"},
        {"fn": "Dhruv",   "ln": "Trivedi",   "mob": "9222345681", "email": None,                       "city": "Vadodara",  "dob": "1988-03-07", "g": "Male",   "addr": "22, Alkapuri",         "pin": "390007"},
        {"fn": "Meera",   "ln": "Agarwal",   "mob": "9222345682", "email": None,                       "city": "Ahmedabad", "dob": "1992-06-15", "g": "Female", "addr": "55, Bodakdev",         "pin": "380054"},
        # Amit's customers
        {"fn": "Rohit",   "ln": "Kumar",     "mob": "9333456789", "email": "rohit.kumar@gmail.com",    "city": "Delhi",     "dob": "1985-01-20", "g": "Male",   "addr": "44, Lajpat Nagar",    "pin": "110024"},
        {"fn": "Pooja",   "ln": "Sharma",    "mob": "9333456790", "email": None,                       "city": "Noida",     "dob": "1993-07-11", "g": "Female", "addr": "12, Sector 62",        "pin": "201309"},
        {"fn": "Arjun",   "ln": "Malhotra",  "mob": "9333456791", "email": None,                       "city": "Delhi",     "dob": "1977-04-25", "g": "Male",   "addr": "78, Defence Colony",   "pin": "110024"},
        {"fn": "Neha",    "ln": "Gupta",     "mob": "9333456792", "email": None,                       "city": "Gurgaon",   "dob": "1987-10-30", "g": "Female", "addr": "33, DLF Phase 2",      "pin": "122002"},
        {"fn": "Deepak",  "ln": "Chaudhary", "mob": "9333456793", "email": None,                       "city": "Delhi",     "dob": "1965-12-15", "g": "Male",   "addr": "66, Rohini",           "pin": "110085"},
    ]
    customer_ids = []
    for i, c in enumerate(customers_raw):
        doc = {
            "agent_id": agent_ids[i // 5], "first_name": c["fn"], "middle_name": None,
            "last_name": c["ln"], "mobile": c["mob"], "email": c["email"],
            "city": c["city"], "address": c["addr"], "pincode": c["pin"],
            "dob": c["dob"], "age": calculate_age(c["dob"]), "gender": c["g"],
            "reference": None, "notes": None, "created_at": datetime.now(timezone.utc).isoformat(),
        }
        r = await db.customers.insert_one(doc)
        customer_ids.append(str(r.inserted_id))

    # ── Life Policies (10) ────────────────────────────────────
    life_raw = [
        # customer_ids[0]=Vikram, [1]=Sunita, [2]=Rahul, [3]=Anita, [4]=Sanjay
        # customer_ids[5]=Kavya, [6]=Nilesh, [10]=Rohit, [11]=Pooja, [12]=Arjun
        {"cid": customer_ids[0],  "aid": agent_ids[0], "provider": "LIC",              "plan": "Jeevan Anand",         "pol": "LIC-001-2021", "start": "2021-01-07", "term": 20, "prem": 15000, "mode": "Monthly",    "mat": "2041-01-07", "sa": 1000000, "nom": "Sunita Singh",  "nom_dob": "1984-05-12", "nom_rel": "Spouse",  "npd_days": 7},
        {"cid": customer_ids[1],  "aid": agent_ids[0], "provider": "HDFC Life",        "plan": "Sanchay Plus",          "pol": "HDFC-002-2020", "start": "2020-02-15", "term": 25, "prem": 28000, "mode": "Yearly",     "mat": "2045-02-15", "sa": 2500000, "nom": "Arun Mehta",    "nom_dob": "1973-11-08", "nom_rel": "Spouse",  "npd_days": 15},
        {"cid": customer_ids[2],  "aid": agent_ids[0], "provider": "SBI Life",         "plan": "Smart Shield",          "pol": "SBI-003-2022",  "start": "2022-01-25", "term": 15, "prem": 9500,  "mode": "Monthly",    "mat": "2037-01-25", "sa": 750000,  "nom": "Rekha Joshi",   "nom_dob": "1962-03-17", "nom_rel": "Mother",  "npd_days": 25},
        {"cid": customer_ids[3],  "aid": agent_ids[0], "provider": "LIC",              "plan": "Jeevan Labh",           "pol": "LIC-004-2019",  "start": "2019-03-10", "term": 16, "prem": 22000, "mode": "Quarterly",  "mat": "2035-03-10", "sa": 1500000, "nom": "Suresh Desai",  "nom_dob": "1966-08-25", "nom_rel": "Spouse",  "npd_days": 45},
        {"cid": customer_ids[4],  "aid": agent_ids[0], "provider": "Max Life",         "plan": "Secure Returns Builder","pol": "MAX-005-2022",  "start": "2022-05-20", "term": 20, "prem": 18500, "mode": "Yearly",     "mat": "2042-05-20", "sa": 2000000, "nom": "Rekha Gupta",   "nom_dob": "1981-02-14", "nom_rel": "Spouse",  "npd_days": 60},
        {"cid": customer_ids[5],  "aid": agent_ids[1], "provider": "LIC",              "plan": "Jeevan Umang",          "pol": "LIC-006-2023",  "start": "2023-02-10", "term": 30, "prem": 11000, "mode": "Monthly",    "mat": "2053-02-10", "sa": 1200000, "nom": "Dhara Shah",    "nom_dob": "1998-09-05", "nom_rel": "Sister",  "npd_days": 10},
        {"cid": customer_ids[6],  "aid": agent_ids[1], "provider": "ICICI Prudential", "plan": "iProtect Smart",        "pol": "ICICI-007-2021","start": "2021-02-20", "term": 20, "prem": 32000, "mode": "Yearly",     "mat": "2041-02-20", "sa": 5000000, "nom": "Nisha Patel",   "nom_dob": "1985-07-20", "nom_rel": "Spouse",  "npd_days": 20},
        {"cid": customer_ids[10], "aid": agent_ids[2], "provider": "LIC",              "plan": "New Endowment Plan",    "pol": "LIC-008-2020",  "start": "2020-02-05", "term": 20, "prem": 19000, "mode": "Quarterly",  "mat": "2040-02-05", "sa": 1800000, "nom": "Seema Kumar",   "nom_dob": "1988-04-30", "nom_rel": "Spouse",  "npd_days": 5},
        {"cid": customer_ids[11], "aid": agent_ids[2], "provider": "HDFC Life",        "plan": "Click 2 Invest",        "pol": "HDFC-009-2023", "start": "2023-03-05", "term": 10, "prem": 25000, "mode": "Monthly",    "mat": "2033-03-05", "sa": 3000000, "nom": "Anand Sharma",  "nom_dob": "1991-12-11", "nom_rel": "Spouse",  "npd_days": 35},
        {"cid": customer_ids[12], "aid": agent_ids[2], "provider": "Bajaj Allianz",    "plan": "iGain IV",              "pol": "BAJAJ-010-2019","start": "2019-04-25", "term": 20, "prem": 42000, "mode": "Yearly",     "mat": "2039-04-25", "sa": 4000000, "nom": "Sunita Malhotra","nom_dob": "1979-06-18","nom_rel": "Spouse",  "npd_days": 50},
    ]
    life_count = 0
    for p in life_raw:
        doc = {
            "customer_id": p["cid"], "agent_id": p["aid"],
            "provider": p["provider"], "plan_name": p["plan"], "policy_number": p["pol"],
            "start_date": p["start"], "term": p["term"], "premium": p["prem"],
            "payment_mode": p["mode"], "maturity_date": p["mat"],
            "client_id": None, "sum_assured": p["sa"],
            "nominee_name": p["nom"], "nominee_dob": p["nom_dob"], "nominee_relationship": p["nom_rel"],
            "next_payment_date": npd(p["npd_days"]),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await db.life_policies.insert_one(doc)
        life_count += 1

    # ── Health Policies (8) ───────────────────────────────────
    health_raw = [
        {"cid": customer_ids[0],  "aid": agent_ids[0], "provider": "Star Health",     "plan": "Comprehensive",           "pol": "STAR-H001-2022", "start": "2022-02-12", "prem": 18000, "mode": "Yearly",      "ins_id": "SH20221234", "sa": 500000,  "type": "Individual",  "pan": "ABCPK1234F", "mob": "9111234567", "email": "vikram.singh@gmail.com",  "npd_days": 12},
        {"cid": customer_ids[1],  "aid": agent_ids[0], "provider": "HDFC Ergo",       "plan": "Optima Restore",          "pol": "HDFC-H002-2021", "start": "2021-02-22", "prem": 24000, "mode": "Yearly",      "ins_id": "HE20215678", "sa": 1000000, "type": "Family",     "pan": "BCDPL2345G", "mob": "9111234568", "email": "sunita.mehta@gmail.com",  "npd_days": 22},
        {"cid": customer_ids[5],  "aid": agent_ids[1], "provider": "New India",       "plan": "Mediclaim Policy",        "pol": "NIA-H003-2023",  "start": "2023-02-08", "prem": 12000, "mode": "Yearly",      "ins_id": "NI20239012", "sa": 300000,  "type": "Individual",  "pan": "CDEPM3456H", "mob": "9222345678", "email": "kavya.shah@gmail.com",    "npd_days": 8},
        {"cid": customer_ids[8],  "aid": agent_ids[1], "provider": "Star Health",     "plan": "Senior Citizen Red Carpet","pol": "STAR-H004-2021", "start": "2021-02-28", "prem": 22000, "mode": "Yearly",      "ins_id": "SH20213456", "sa": 400000,  "type": "Individual",  "pan": "DEFPN4567I", "mob": "9222345681", "email": None,                      "npd_days": 28},
        {"cid": customer_ids[10], "aid": agent_ids[2], "provider": "HDFC Ergo",       "plan": "my:health Suraksha",      "pol": "HDFC-H005-2022", "start": "2022-02-18", "prem": 16500, "mode": "Yearly",      "ins_id": "HE20227890", "sa": 500000,  "type": "Individual",  "pan": "EFGPO5678J", "mob": "9333456789", "email": "rohit.kumar@gmail.com",   "npd_days": 18},
        {"cid": customer_ids[11], "aid": agent_ids[2], "provider": "Care Health",     "plan": "Care",                    "pol": "CARE-H006-2023", "start": "2023-03-10", "prem": 14000, "mode": "Yearly",      "ins_id": "CH20231234", "sa": 500000,  "type": "Family",     "pan": "FGHPP6789K", "mob": "9333456790", "email": None,                      "npd_days": 40},
        {"cid": customer_ids[13], "aid": agent_ids[2], "provider": "Niva Bupa",       "plan": "Go Active",               "pol": "BUPA-H007-2023", "start": "2023-08-15", "prem": 9800,  "mode": "Half-Yearly", "ins_id": "NB20234567", "sa": 300000,  "type": "Individual",  "pan": "GHIPQ7890L", "mob": "9333456792", "email": None,                      "npd_days": 55},
        {"cid": customer_ids[14], "aid": agent_ids[2], "provider": "Oriental Insurance","plan": "Happy Family Floater",  "pol": "ORI-H008-2020",  "start": "2020-02-03", "prem": 19500, "mode": "Yearly",      "ins_id": "OI20208901", "sa": 600000,  "type": "Family",     "pan": "HIJPR8901M", "mob": "9333456793", "email": None,                      "npd_days": 3},
    ]
    health_count = 0
    for p in health_raw:
        doc = {
            "customer_id": p["cid"], "agent_id": p["aid"],
            "provider": p["provider"], "plan_name": p["plan"], "policy_number": p["pol"],
            "start_date": p["start"], "premium": p["prem"], "payment_mode": p["mode"],
            "insurance_id": p["ins_id"], "sum_assured": p["sa"],
            "policy_type": p["type"], "pan": p["pan"], "mobile": p["mob"], "email": p["email"],
            "next_payment_date": npd(p["npd_days"]),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await db.health_policies.insert_one(doc)
        health_count += 1

    logger.info(f"Seed complete: 3 agents, {len(customer_ids)} customers, {life_count} life, {health_count} health policies")
    return {
        "message": "Sample data seeded successfully",
        "agents": 3,
        "customers": len(customer_ids),
        "life_policies": life_count,
        "health_policies": health_count,
    }

# ── STARTUP ───────────────────────────────────────────────────
@app.on_event("startup")
async def startup_event():
    await db.users.create_index("email", unique=True)
    await db.read_notifications.create_index([("user_id", 1), ("notification_id", 1)], unique=True)
    await db.customers.create_index("agent_id")
    await db.life_policies.create_index("agent_id")
    await db.health_policies.create_index("agent_id")

    admin_email = os.environ.get("ADMIN_EMAIL", "admin@insurance.com").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "Admin@123")
    existing = await db.users.find_one({"email": admin_email})
    if existing is None:
        await db.users.insert_one({"email": admin_email, "password_hash": hash_password(admin_password), "role": "admin", "first_name": "Admin", "middle_name": None, "last_name": "User", "is_active": True, "created_at": datetime.now(timezone.utc).isoformat()})
        logger.info(f"Admin seeded: {admin_email}")
    elif not verify_password(admin_password, existing.get("password_hash", "")):
        await db.users.update_one({"email": admin_email}, {"$set": {"password_hash": hash_password(admin_password)}})
        logger.info("Admin password updated")

    os.makedirs("/app/memory", exist_ok=True)
    with open("/app/memory/test_credentials.md", "w") as f:
        f.write(f"# Test Credentials\n\n## Admin Account\n- Email: {admin_email}\n- Password: {admin_password}\n- Role: admin\n\n## Notes\n- Only admin can create agent accounts\n- Agents manage their own customers/policies\n")

app.include_router(api_router)

@app.on_event("shutdown")
async def shutdown_db_client():
    motor_client.close()

# Auth Testing Guide

## Step 1: Verify Admin Seeded
```bash
mongosh
use insurance_portal
db.users.find({role: "admin"}).pretty()
```
Verify: bcrypt hash starts with `$2b$`

## Step 2: Test Login API
```bash
curl -c cookies.txt -X POST http://localhost:8001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@insurance.com","password":"Admin@123"}'
```

## Step 3: Test /me Endpoint
```bash
curl -b cookies.txt http://localhost:8001/api/auth/me
```

## Step 4: Test Agent Creation (admin only)
```bash
curl -b cookies.txt -X POST http://localhost:8001/api/agents \
  -H "Content-Type: application/json" \
  -d '{"email":"agent@test.com","password":"Test@123","first_name":"Test","last_name":"Agent"}'
```

## Step 5: Test Customer Creation
```bash
curl -b cookies.txt -X POST http://localhost:8001/api/customers \
  -H "Content-Type: application/json" \
  -d '{"first_name":"John","last_name":"Doe","mobile":"9999999999"}'
```

## Expected Behaviors
- Admin can create/read/update/delete agents
- Agent can only see their own customers
- Admin can see all customers
- Next payment date auto-calculated on policy creation
- Notifications generated dynamically for upcoming renewals

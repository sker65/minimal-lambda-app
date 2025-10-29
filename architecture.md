# Minimal AWS Lambda Web Application - Architecture Overview

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         USER BROWSER                            │
└──────────────────────┬──────────────────────────────────────────┘
                       │
                       │ HTTPS
                       ▼
┌─────────────────────────────────────────────────────────────────┐
│                      CLOUDFRONT (CDN)                           │
│                    HTTPS Distribution                           │
└──────────────────────┬──────────────────────────────────────────┘
                       │
                       │ Origin Fetch
                       ▼
┌─────────────────────────────────────────────────────────────────┐
│                   S3 BUCKET (Static Website)                    │
│              React SPA (index.html, JS, CSS)                    │
└─────────────────────────────────────────────────────────────────┘
                       │
                       │ API Calls (HTTPS)
                       ▼
┌─────────────────────────────────────────────────────────────────┐
│                 API GATEWAY (HTTP API)                          │
│                   REST Endpoints                                │
│            /api/public  /api/private                            │
└──────────────────────┬──────────────────────────────────────────┘
                       │
                       │ Lambda Proxy Integration
                       ▼
┌─────────────────────────────────────────────────────────────────┐
│                    AWS LAMBDA FUNCTION                          │
│                   Node.js + Fastify                             │
│                                                                 │
│  ┌──────────────────────────────────────────────────────┐       │
│  │  Authentication Middleware (JWT Verification)        │       │
│  └──────────────────────────────────────────────────────┘       │
│                          │                                      │
│  ┌──────────────────────┴────────────────────────────┐          │
│  │                                                   │          │
│  ▼                                                   ▼          │
│  Public Endpoints                          Private Endpoints    │
│  (No Auth)                                 (Requires Token)     │
└──────────────────────┬────────────────────────────┬─────────────┘
                       │                            │
                       │                            │ Read/Write
                       │                            ▼
                       │              ┌──────────────────────────┐
                       │              │   DYNAMODB TABLE         │
                       │              │   (NoSQL Database)       │
                       │              │   User Data Storage      │
                       │              └──────────────────────────┘
                       │
                       │ JWT Verification
                       ▼
         ┌──────────────────────────────────┐
         │      AWS COGNITO                 │
         │      User Pool                   │
         │  ┌────────────────────────────┐  │
         │  │  User Management           │  │
         │  │  - Sign Up / Sign In       │  │
         │  │  - Password Reset          │  │
         │  │  - JWT Token Issuance      │  │
         │  └────────────────────────────┘  │
         │                                  │
         │  ┌────────────────────────────┐  │
         │  │  Hosted UI                 │  │
         │  │  - Login Page              │  │
         │  │  - OAuth2 Flow             │  │
         │  └────────────────────────────┘  │
         └──────────────────────────────────┘
```

## Component Details

### 1. Frontend Layer
```
┌──────────────────────────────────────┐
│         REACT APPLICATION            │
│  Built with Vite, Single Page App    │
├──────────────────────────────────────┤
│  Components:                         │
│  • Home Page (/)                     │
│  • Public Page (/public)             │
│  • Login Page (/login)               │
│  • Callback Page (/callback)         │
│  • Private Page (/private) 🔒        │
├──────────────────────────────────────┤
│  State Management:                   │
│  • Token in localStorage             │
│  • React Router for navigation       │
│  • Environment variables (.env)      │
└──────────────────────────────────────┘
```

### 2. Backend Layer
```
┌───────────────────────────────────────────────────┐
│              FASTIFY ON LAMBDA                    │
├───────────────────────────────────────────────────┤
│  Middleware Stack:                                │
│  1. CORS Configuration                            │
│  2. JWT Verification (authenticate decorator)     │
│  3. Route Handlers                                │
├───────────────────────────────────────────────────┤
│  Endpoints:                                       │
│                                                   │
│  GET  /api/public                                 │
│  └─> Returns: { message, timestamp }              │
│       Auth: None                                  │
│                                                   │
│  GET  /api/private                                │
│  └─> Returns: { message, user, data }             │
│       Auth: Required                              │
│       DB: Read from DynamoDB                      │
│                                                   │
│  POST /api/private/data                           │
│  └─> Saves user data                              │
│       Auth: Required                              │
│       DB: Write to DynamoDB                       │
└───────────────────────────────────────────────────┘
```

### 3. Data Layer
```
┌──────────────────────────────────────┐
│         DYNAMODB TABLE               │
├──────────────────────────────────────┤
│  Table: sker-app-shared-data         │
│  Billing: Pay-per-request            │
├──────────────────────────────────────┤
│  Schema:                             │
│  {                                   │
│    userId: String (PK),              │
│    data: Any,                        │
│    updatedAt: String                 │
│  }                                   │
└──────────────────────────────────────┘
```

### 4. Authentication Flow
```
┌─────────┐                                    ┌──────────┐
│ Browser │                                    │ Cognito  │
└────┬────┘                                    └────┬─────┘
     │                                              │
     │ 1. Click "Login"                             │
     │────────────────────────────────────────────> │
     │                                              │
     │ 2. Redirect to Cognito Hosted UI             │
     │ <──────────────────────────────────────────  │
     │                                              │
     │ 3. User enters credentials                   │
     │────────────────────────────────────────────> │
     │                                              │
     │ 4. Validate credentials                      │
     │                                     [Verify] │
     │                                              │
     │ 5. Redirect with tokens in URL hash          │
     │    /callback#access_token=xxx&id_token=yyy   │
     │ <─────────────────────────────────────────   │
     │                                              │
     │ 6. Extract access_token                      │
     │ [Parse hash]                                 │
     │                                              │
     │ 7. Store token in localStorage               │
     │ [Save]                                       │
     │                                              │
     │ 8. Navigate to /private                      │
     │                                              │
     │ 9. API call with Authorization header        │
     │    Authorization: Bearer xxx                 │
     │────────────────────────────────────────────> │
     │                                              │
     │ 10. Verify JWT token                         │
     │                                     [Verify] │
     │                                              │
     │ 11. Return user data                         │
     │ <──────────────────────────────────────────  │
```

## Branch Deployment Architecture

### Shared Resources (Deploy Once)
```
┌────────────────────────────────────────────────────────┐
│                 SHARED RESOURCES                       │
│              (sker-app-shared stack)                   │
├────────────────────────────────────────────────────────┤
│                                                        │
│  ┌──────────────────────────────────────────────┐      │
│  │   DynamoDB: sker-app-shared-data             │      │
│  │   • All branches share same data             │      │
│  │   • Production data available everywhere     │      │
│  └──────────────────────────────────────────────┘      │
│                                                        │
│  ┌──────────────────────────────────────────────┐      │
│  │   Cognito: sker-app-shared-users             │      │
│  │   • Single user pool for all branches        │      │
│  │   • Users log in once, work everywhere       │      │
│  └──────────────────────────────────────────────┘      │
│                                                        │
└────────────────────────────────────────────────────────┘
                            │
                            │ References via CloudFormation Exports
                            │
        ┌───────────────────┼───────────────────┐
        │                   │                   │
        ▼                   ▼                   ▼
┌───────────────┐   ┌───────────────┐   ┌───────────────┐
│ MAIN BRANCH   │   │ FEATURE-123   │   │ FEATURE-456   │
│ (Production)  │   │ (Testing)     │   │ (Testing)     │
├───────────────┤   ├───────────────┤   ├───────────────┤
│ Lambda        │   │ Lambda        │   │ Lambda        │
│ API Gateway   │   │ API Gateway   │   │ API Gateway   │
│ S3 + CF       │   │ S3 + CF       │   │ S3 + CF       │
│               │   │               │   │               │
│ api-main.com  │   │ api-f123.com  │   │ api-f456.com  │
└───────────────┘   └───────────────┘   └───────────────┘
```

### Multi-Branch Deployment Flow
```
                    ┌──────────────────┐
                    │  Developer       │
                    └────────┬─────────┘
                             │
                             │ git push feature-123
                             ▼
                    ┌──────────────────┐
                    │  CI/CD Pipeline  │
                    └────────┬─────────┘
                             │
                             │ ./deploy-branch-stack.sh feature-123
                             ▼
        ┌────────────────────────────────────────────┐
        │                                            │
        ▼                                            ▼
┌──────────────────┐                      ┌──────────────────┐
│  Package Lambda  │                      │  Build Frontend  │
│  backend/        │                      │  frontend/       │
└────────┬─────────┘                      └────────┬─────────┘
         │                                          │
         │ Upload to S3                             │
         ▼                                          │
┌──────────────────┐                                │
│  S3: lambda.zip  │                                │
└────────┬─────────┘                                │
         │                                          │
         │ Deploy CloudFormation                    │
         ▼                                          │
┌────────────────────────────────┐                  │
│  Create Branch Resources:      │                  │
│  • Lambda Function             │                  │
│  • API Gateway                 │                  │
│  • S3 Website Bucket           │                  │
│  • IAM Roles                   │                  │
└────────┬───────────────────────┘                  │
         │                                          │
         │ Update Lambda Code                       │
         ▼                                          │
┌──────────────────┐                                │
│  Lambda Running  │                                │
└──────────────────┘                                │
                                                    │
                             Upload to S3           │
                             ◄──────────────────────┘
                             │
                             ▼
                    ┌──────────────────┐
                    │  S3 Website      │
                    │  Bucket          │
                    └────────┬─────────┘
                             │
                             │ Serve via CloudFront (optional)
                             ▼
                    ┌──────────────────┐
                    │  Branch Live!    │
                    │  https://...     │
                    └──────────────────┘
```

## Request Flow Example

### Public Request (No Authentication)
```
1. User visits https://your-app.cloudfront.net/public

   Browser
      │
      ▼
   CloudFront (HTTPS)
      │
      ▼
   S3 (Static React App)
      │
      │ React Router loads PublicPage component
      ▼
   useEffect triggers API call
      │
      ▼
   fetch(API_URL/api/public)
      │
      ▼
   API Gateway
      │
      ▼
   Lambda (Fastify)
      │
      ▼
   Route Handler: GET /api/public
      │
      ▼
   return { message: "This is public data", timestamp: Date.now() }
      │
      ▼
   Response back to browser
      │
      ▼
   Display data on page
```

### Private Request (With Authentication)
```
1. User clicks "Login"
   
   Browser
      │
      ▼
   Redirect to: https://cognito-domain.auth.aws.com/login
      │
      ▼
   Cognito Hosted UI
      │
      │ User enters credentials
      ▼
   Verify credentials
      │
      ▼
   Generate JWT tokens
      │
      ▼
   Redirect to: https://app.com/callback#access_token=xxx
      │
      ▼
   Browser (CallbackPage component)
      │
      │ Extract access_token from URL
      ▼
   Store token in localStorage
      │
      ▼
   Navigate to /private

2. Private page loads

   PrivatePage component
      │
      ▼
   useEffect triggers API call
      │
      ▼
   fetch(API_URL/api/private, {
     headers: { Authorization: "Bearer xxx" }
   })
      │
      ▼
   API Gateway
      │
      ▼
   Lambda (Fastify)
      │
      ▼
   authenticate middleware
      │
      │ Extract token from Authorization header
      ▼
   aws-jwt-verify: verify token with Cognito
      │
      ▼
   If valid: extract userId from token
      │
      ▼
   Route Handler: GET /api/private
      │
      ▼
   DynamoDB GetItem(userId)
      │
      ▼
   return { message, user, data: dbResult }
      │
      ▼
   Response back to browser
      │
      ▼
   Display private data on page
```

## AWS Resource Dependencies

```
┌─────────────────────────────────────────────────────────┐
│                   IAM PERMISSIONS                       │
└──────────────────────┬──────────────────────────────────┘
                       │
                       │ Execution Role
                       ▼
          ┌────────────────────────┐
          │   Lambda Function      │
          └────────┬───────────────┘
                   │
        ┌──────────┼──────────┐
        │          │          │
        ▼          ▼          ▼
   ┌────────┐ ┌────────┐ ┌────────────┐
   │CloudWatch│ │DynamoDB│ │   Cognito │
   │  Logs  │ │        │ │ (verify)   │
   └────────┘ └────────┘ └────────────┘
```

## Environment Variables Flow

```
Developer Machine:
  frontend/.env
  ├─ VITE_API_URL
  ├─ VITE_COGNITO_DOMAIN
  └─ VITE_COGNITO_CLIENT_ID
       │
       │ npm run build (compile-time injection)
       ▼
  frontend/dist/index.html
  frontend/dist/assets/index-xyz.js
       │
       │ Contains hardcoded values
       │
       │ aws s3 sync
       ▼
  S3 Bucket
       │
       │ CloudFront serves
       ▼
  User's Browser
  (JavaScript has values baked in)

CloudFormation:
  Environment variables for Lambda
  ├─ TABLE_NAME → from Shared Stack Export
  ├─ COGNITO_USER_POOL_ID → from Shared Stack Export
  └─ COGNITO_CLIENT_ID → from Shared Stack Export
       │
       │ CloudFormation Deploy
       ▼
  Lambda Function
  (process.env.TABLE_NAME available at runtime)
```

## Cost Breakdown (Approximate)

```
┌──────────────────────────────────────────────────────┐
│                   MONTHLY COSTS                       │
├──────────────────────────────────────────────────────┤
│                                                      │
│  Shared Resources (per account):                    │
│  • DynamoDB (pay-per-request)    $0 - $2           │
│  • Cognito (50k MAU free)        $0                 │
│                                                      │
│  Per Branch:                                         │
│  • Lambda (1M requests free)     $0 - $1           │
│  • API Gateway (HTTP API)        $0 - $1           │
│  • S3 (5GB free)                 $0                 │
│  • CloudFront (optional)         $0 - $1           │
│                                                      │
│  Total for 3 branches:           $0 - $8/month      │
│  (mostly within free tier)                          │
│                                                      │
└──────────────────────────────────────────────────────┘
```

## Security Model

```
┌────────────────────────────────────────────────────┐
│                 SECURITY LAYERS                     │
├────────────────────────────────────────────────────┤
│                                                    │
│  1. Transport Layer                                │
│     • CloudFront enforces HTTPS                    │
│     • TLS 1.2+ encryption                          │
│                                                    │
│  2. Authentication                                  │
│     • AWS Cognito manages users                    │
│     • JWT tokens (expires in 1 hour)              │
│     • OAuth2 implicit flow                         │
│                                                    │
│  3. Authorization                                   │
│     • Lambda verifies JWT signature                │
│     • Checks token expiration                      │
│     • Extracts userId for data access              │
│                                                    │
│  4. Data Access                                     │
│     • Lambda IAM role has DynamoDB permissions     │
│     • Row-level security via userId PK             │
│     • No direct database access from frontend      │
│                                                    │
│  5. API Gateway                                     │
│     • CORS configured                              │
│     • Rate limiting (optional)                     │
│     • Request validation (optional)                │
│                                                    │
└────────────────────────────────────────────────────┘
```

## Deployment Strategies

### Strategy 1: Frontend-only Branch Deployment
```
Use Case: Testing UI changes, design iterations

┌─────────────┐
│   Shared    │  ← Same backend for all branches
│   Backend   │
│   Lambda    │
└──────┬──────┘
       │
       │ All branches use same API
       │
   ┌───┴────┬────────┐
   │        │        │
   ▼        ▼        ▼
┌─────┐ ┌─────┐ ┌─────┐
│Main │ │F-123│ │F-456│  ← Different frontends
│ UI  │ │ UI  │ │ UI  │
└─────┘ └─────┘ └─────┘

Command: ./deploy-branch.sh feature-123
```

### Strategy 2: Full Stack Branch Deployment
```
Use Case: Testing backend changes, new APIs

┌─────────────┐
│   Shared    │
│  Database   │  ← Same data for all branches
│  + Cognito  │
└──────┬──────┘
       │
       │ All branches share data & users
       │
   ┌───┴────┬────────┐
   │        │        │
   ▼        ▼        ▼
┌─────┐ ┌─────┐ ┌─────┐
│Main │ │F-123│ │F-456│  ← Different Lambda + API + Frontend
│Stack│ │Stack│ │Stack│
└─────┘ └─────┘ └─────┘

Command: ./deploy-branch-stack.sh feature-123
```

## Summary

### What We Built
- ✅ Serverless web application (no servers to manage)
- ✅ React frontend with routing and authentication
- ✅ Fastify backend on Lambda with REST API
- ✅ DynamoDB for data persistence
- ✅ AWS Cognito for user authentication
- ✅ CloudFront for HTTPS distribution
- ✅ Branch deployment system for testing

### Key Benefits
- 💰 Cost-effective (mostly free tier)
- 🚀 Auto-scaling (Lambda + DynamoDB)
- 🔒 Secure (JWT auth, HTTPS, IAM)
- 🌿 Branch deployments (test safely)
- 🔄 Shared resources (test with real data)
- ⚡ Fast deployment (minutes, not hours)

### Trade-offs Made for Simplicity
- Using implicit OAuth flow (simpler than PKCE)
- Single DynamoDB table (could normalize later)
- No API versioning (can add /v1/ prefix later)
- Basic error handling (can enhance later)
- No monitoring/alerting yet (can add CloudWatch)
- S3 website instead of SPA routing (can add later)
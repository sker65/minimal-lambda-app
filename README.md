# Minimal AWS Lambda Web Application

A simple, production-ready web application running on AWS Lambda with:
- **Frontend**: Static React app (Vite build) hosted on S3
- **Backend**: Fastify on Lambda with API Gateway HTTP API
- **Database**: DynamoDB
- **Authentication**: AWS Cognito (managed service)

## Architecture

```
User → S3 (React) → API Gateway → Lambda (Fastify) → DynamoDB
                                    ↓
                                 Cognito (Auth)
```

## Project Structure

```
├── backend/
│   ├── index.js           # Lambda handler with Fastify
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.jsx        # Main React component
│   │   └── main.jsx
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── template.yaml          # AWS SAM template
└── deploy.sh             # Deployment script
```

## Prerequisites

- Node.js 18+
- AWS CLI configured
- AWS SAM CLI installed
- An AWS account

## Local Development

### Backend

```bash
cd backend
npm install
# Run locally (requires SAM local)
sam local start-api
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
# Edit .env with your local API endpoint
npm run dev
```

Visit http://localhost:5173

## Deployment

### 1. Deploy Infrastructure

```bash
chmod +x deploy.sh
./deploy.sh
```

During `sam deploy --guided`, provide:
- Stack name (e.g., `my-app`)
- AWS region
- Cognito domain prefix (must be unique)
- Confirm deployment settings

### 2. Configure Frontend

After deployment, get the outputs:

```bash
aws cloudformation describe-stacks --stack-name YOUR_STACK_NAME --query 'Stacks[0].Outputs'
```

Update `frontend/.env`:

```env
VITE_API_URL=https://xxxxx.execute-api.region.amazonaws.com
VITE_COGNITO_DOMAIN=your-domain.auth.region.amazoncognito.com
VITE_COGNITO_CLIENT_ID=your-client-id
```

### 3. Build and Upload Frontend

```bash
cd frontend
npm run build
aws s3 sync dist/ s3://YOUR_BUCKET_NAME
```

### 4. Create a Test User

```bash
aws cognito-idp sign-up \
  --client-id YOUR_CLIENT_ID \
  --username user@example.com \
  --password TempPassword123! \
  --user-attributes Name=email,Value=user@example.com

# Confirm the user (admin command)
aws cognito-idp admin-confirm-sign-up \
  --user-pool-id YOUR_USER_POOL_ID \
  --username user@example.com
```

## API Endpoints

- `GET /api/public` - Public endpoint (no auth required)
- `GET /api/private` - Private endpoint (requires auth)
- `POST /api/private/data` - Save user data (requires auth)

## Authentication Flow

1. User clicks "Login" → Redirects to Cognito Hosted UI
2. User signs in with email/password
3. Cognito redirects back with access token in URL hash
4. Frontend extracts token and stores in localStorage
5. Token is sent in Authorization header for private API calls

## Key Features

- **Minimal setup**: Single SAM template for all infrastructure
- **Serverless**: Pay only for what you use
- **Managed auth**: No need to build your own auth system
- **Scalable**: Lambda and DynamoDB scale automatically
- **Simple**: No complex build processes or dependencies

## Cost Considerations

With AWS Free Tier:
- Lambda: 1M requests/month free
- DynamoDB: 25GB storage + 200M requests free
- Cognito: 50,000 MAU free
- S3: 5GB storage + 20,000 GET requests free

Expected cost for low traffic: **$0-5/month**

## Security Notes

- All API calls use HTTPS
- Tokens are JWT validated by Cognito
- DynamoDB access is restricted by IAM
- CORS is configured (update for production domains)
- Frontend bucket policy allows public read (standard for static sites)

## Customization

### Add more API endpoints

Edit `backend/index.js`:

```javascript
fastify.get('/api/custom', { preHandler: [fastify.authenticate] }, async (request, reply) => {
  return { custom: 'data' };
});
```

### Add more frontend routes

Edit `frontend/src/App.jsx`:

```jsx
<Route path="/custom" element={<CustomPage />} />
```

### Change to Auth0 (Alternative)

Replace AWS Cognito with Auth0:

1. Replace `aws-jwt-verify` with `express-oauth2-jwt-bearer`
2. Update verifier in `backend/index.js`
3. Update login flow in `frontend/src/App.jsx`
4. Remove Cognito from `template.yaml`

## Troubleshooting

**CORS errors**: Check API Gateway CORS settings and ensure frontend URL is allowed

**401 Unauthorized**: Check token is valid and not expired (tokens expire after 1 hour)

**DynamoDB errors**: Verify Lambda has proper IAM permissions in template.yaml

**Cognito redirect fails**: Verify callback URLs are configured correctly in Cognito client

## Next Steps (Optional Enhancements)

- Add CloudFront for frontend CDN
- Add custom domain with Route53
- Add API rate limiting
- Add CloudWatch alarms
- Add backup for DynamoDB
- Add CI/CD pipeline
- Add unit tests
- Add environment-specific configs

## License

MIT

const fastify = require('fastify')({ logger: true });
const awsLambdaFastify = require('@fastify/aws-lambda');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand, GetCommand, QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { CognitoJwtVerifier } = require('aws-jwt-verify');

// DynamoDB setup
const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);
const TABLE_NAME = process.env.TABLE_NAME;

// Cognito JWT verifier
const verifier = CognitoJwtVerifier.create({
  userPoolId: process.env.COGNITO_USER_POOL_ID,
  tokenUse: 'access',
  clientId: process.env.COGNITO_CLIENT_ID,
});

// CORS
fastify.register(require('@fastify/cors'), {
  origin: true,
  credentials: true,
});

// Auth middleware
fastify.decorate('authenticate', async (request, reply) => {
  try {
    const token = request.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return reply.code(401).send({ error: 'No token provided' });
    }
    const payload = await verifier.verify(token);
    request.user = payload;
  } catch (err) {
    return reply.code(401).send({ error: 'Invalid token' });
  }
});

// Public endpoint
fastify.get('/api/public', async (request, reply) => {
  return { message: 'This is public data', timestamp: Date.now() };
});

// Private endpoint - requires authentication
fastify.get('/api/private', { preHandler: [fastify.authenticate] }, async (request, reply) => {
  const userId = request.user.sub;
  
  // Get user data from DynamoDB
  const result = await docClient.send(new GetCommand({
    TableName: TABLE_NAME,
    Key: { userId }
  }));
  
  return {
    message: 'This is private data',
    user: request.user.username || userId,
    data: result.Item || {}
  };
});

// Private endpoint - create/update user data
fastify.post('/api/private/data', { preHandler: [fastify.authenticate] }, async (request, reply) => {
  const userId = request.user.sub;
  const { data } = request.body;
  
  await docClient.send(new PutCommand({
    TableName: TABLE_NAME,
    Item: {
      userId,
      data,
      updatedAt: new Date().toISOString()
    }
  }));
  
  return { success: true };
});

// Export Lambda handler
exports.handler = awsLambdaFastify(fastify);

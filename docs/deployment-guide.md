# 🚀 Deployment Guide
## NestJS Enterprise Authentication System

---

# Table of Contents

1. [Overview](#1-overview)
2. [Pre-Deployment Checklist](#2-pre-deployment-checklist)
3. [Docker Deployment](#3-docker-deployment)
4. [Railway Deployment](#4-railway-deployment)
5. [DigitalOcean Deployment](#5-digitalocean-deployment)
6. [AWS Deployment](#6-aws-deployment)
7. [Render Deployment](#7-render-deployment)
8. [Fly.io Deployment](#8-flyio-deployment)
9. [VPS Deployment](#9-vps-deployment)
10. [Environment Configuration](#10-environment-configuration)
11. [Database Setup](#11-database-setup)
12. [SSL/TLS Configuration](#12-ssltls-configuration)
13. [Monitoring & Logging](#13-monitoring--logging)
14. [Scaling Strategies](#14-scaling-strategies)
15. [Backup & Recovery](#15-backup--recovery)
16. [Security Hardening](#16-security-hardening)
17. [Troubleshooting](#17-troubleshooting)

---

# 1. Overview

## 1.1 Deployment Options

| Platform | Difficulty | Cost | Best For |
|----------|------------|------|----------|
| **Railway** | ⭐ Easy | $5-20/mo | Quick deploys, small projects |
| **Render** | ⭐ Easy | $7-25/mo | Simple scaling, free tier |
| **Fly.io** | ⭐⭐ Medium | $5-20/mo | Global distribution |
| **DigitalOcean** | ⭐⭐ Medium | $12-50/mo | App Platform or Droplets |
| **AWS** | ⭐⭐⭐ Complex | $20-100+/mo | Enterprise, full control |
| **VPS** | ⭐⭐ Medium | $5-20/mo | Full control, budget |

## 1.2 Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           PRODUCTION ARCHITECTURE                            │
└─────────────────────────────────────────────────────────────────────────────┘

                                    Internet
                                        │
                                        ▼
                              ┌─────────────────┐
                              │   DNS/Domain    │
                              │  (Cloudflare)   │
                              └────────┬────────┘
                                       │
                                       ▼
                              ┌─────────────────┐
                              │  Load Balancer  │
                              │   (SSL/TLS)     │
                              └────────┬────────┘
                                       │
                    ┌──────────────────┼──────────────────┐
                    │                  │                  │
                    ▼                  ▼                  ▼
              ┌──────────┐      ┌──────────┐      ┌──────────┐
              │  App #1  │      │  App #2  │      │  App #3  │
              │ (NestJS) │      │ (NestJS) │      │ (NestJS) │
              └────┬─────┘      └────┬─────┘      └────┬─────┘
                   │                 │                 │
                   └─────────────────┼─────────────────┘
                                     │
                    ┌────────────────┼────────────────┐
                    │                │                │
                    ▼                ▼                ▼
              ┌──────────┐    ┌──────────┐    ┌──────────┐
              │ MongoDB  │    │  Redis   │    │  Email   │
              │ (Atlas)  │    │ (Managed)│    │ (SMTP)   │
              └──────────┘    └──────────┘    └──────────┘
```

---

# 2. Pre-Deployment Checklist

## 2.1 Security Checklist

```
□ Generate strong JWT secrets (min 32 characters)
  openssl rand -base64 32

□ Generate encryption key (exactly 32 characters)
  openssl rand -hex 16

□ Set NODE_ENV=production

□ Configure CORS for your frontend domain only

□ Enable rate limiting

□ Set up SSL/TLS certificates

□ Configure secure headers (helmet)

□ Review and restrict CORS origins

□ Set up database authentication

□ Enable MongoDB connection encryption (SSL)

□ Review all environment variables
```

## 2.2 Performance Checklist

```
□ Database indexes created
  Run: npm run db:index (or fresh-start script)

□ Connection pooling configured

□ Redis caching enabled (optional but recommended)

□ Gzip compression enabled

□ Static assets optimized (if serving any)

□ Health check endpoint working
  GET /api/v1/health
```

## 2.3 Required Environment Variables

```bash
# REQUIRED - Must be set
NODE_ENV=production
DATABASE_URL=mongodb+srv://...
JWT_ACCESS_SECRET=<random-64-chars>
JWT_REFRESH_SECRET=<random-64-chars>
ENCRYPTION_KEY=<random-32-chars>

# REQUIRED for production email
MAIL_HOST=smtp.sendgrid.net
MAIL_USER=apikey
MAIL_PASSWORD=SG.xxxxx
MAIL_FROM=noreply@yourdomain.com

# RECOMMENDED
APP_URL=https://api.yourdomain.com
CORS_ORIGINS=https://yourdomain.com
```

---

# 3. Docker Deployment

## 3.1 Quick Start

```bash
# Clone your repository
git clone https://github.com/yourusername/auth-system.git
cd auth-system

# Copy environment file
cp .env.docker .env

# Edit environment variables
nano .env

# Start all services
docker-compose up -d

# Check status
docker-compose ps

# View logs
docker-compose logs -f app
```

## 3.2 Production Deployment

```bash
# Use production compose file
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d

# Or with environment file
docker-compose --env-file .env.production \
  -f docker-compose.yml \
  -f docker-compose.prod.yml \
  up -d
```

## 3.3 Docker Commands Reference

```bash
# Build images
docker-compose build

# Start services
docker-compose up -d

# Stop services
docker-compose down

# View logs
docker-compose logs -f [service]

# Shell into container
docker-compose exec app sh

# Run database reset
docker-compose exec app npx ts-node scripts/fresh-start.ts --seed

# Scale application
docker-compose up -d --scale app=3

# Update single service
docker-compose up -d --no-deps --build app
```

## 3.4 Docker on Cloud VMs

### DigitalOcean Droplet

```bash
# SSH into your droplet
ssh root@your-droplet-ip

# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Install Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Clone and deploy
git clone https://github.com/yourusername/auth-system.git
cd auth-system
cp .env.docker .env
nano .env  # Edit your values
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

### AWS EC2

```bash
# SSH into EC2 instance
ssh -i your-key.pem ec2-user@your-ec2-ip

# Install Docker (Amazon Linux 2)
sudo yum update -y
sudo amazon-linux-extras install docker -y
sudo service docker start
sudo usermod -a -G docker ec2-user

# Install Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Log out and back in, then deploy
# (same steps as DigitalOcean)
```

---

# 4. Railway Deployment

## 4.1 Overview

Railway is the easiest way to deploy. It automatically:
- Detects NestJS
- Sets up build pipeline
- Provides managed MongoDB
- Handles SSL

## 4.2 Step-by-Step

### Step 1: Create Railway Account

Go to [railway.app](https://railway.app) and sign up with GitHub.

### Step 2: Create New Project

```
1. Click "New Project"
2. Select "Deploy from GitHub repo"
3. Choose your auth-system repository
4. Railway auto-detects NestJS
```

### Step 3: Add MongoDB

```
1. Click "New" → "Database" → "MongoDB"
2. Railway creates a managed MongoDB instance
3. Connection string auto-added as MONGO_URL
```

### Step 4: Add Redis (Optional)

```
1. Click "New" → "Database" → "Redis"
2. Connection details auto-added
```

### Step 5: Configure Environment Variables

Click on your service → "Variables" → Add:

```bash
NODE_ENV=production
PORT=3000

# Use Railway's MongoDB URL (auto-injected as MONGO_URL)
DATABASE_URL=${{MongoDB.MONGO_URL}}

# Generate these locally and paste
JWT_ACCESS_SECRET=your-generated-secret
JWT_REFRESH_SECRET=your-generated-secret
ENCRYPTION_KEY=your-32-char-key

# App settings
APP_URL=https://your-app.up.railway.app
CORS_ORIGINS=https://your-frontend.com

# Email (use SendGrid, Mailgun, etc.)
MAIL_HOST=smtp.sendgrid.net
MAIL_PORT=587
MAIL_USER=apikey
MAIL_PASSWORD=your-sendgrid-key
MAIL_FROM=noreply@yourdomain.com
```

### Step 6: Configure Build

Railway auto-detects, but you can customize in `railway.toml`:

```toml
[build]
builder = "nixpacks"
buildCommand = "npm run build"

[deploy]
startCommand = "npm run start:prod"
healthcheckPath = "/api/v1/health"
healthcheckTimeout = 100
restartPolicyType = "on_failure"
restartPolicyMaxRetries = 3
```

### Step 7: Deploy

```
1. Push to GitHub
2. Railway auto-deploys
3. Click "View Logs" to monitor
4. Get your URL from "Settings" → "Domains"
```

### Step 8: Custom Domain (Optional)

```
1. Go to "Settings" → "Domains"
2. Add custom domain: api.yourdomain.com
3. Update DNS with provided CNAME
4. Railway handles SSL automatically
```

## 4.3 Railway CLI

```bash
# Install CLI
npm install -g @railway/cli

# Login
railway login

# Link project
railway link

# Deploy
railway up

# View logs
railway logs

# Open dashboard
railway open
```

---

# 5. DigitalOcean Deployment

## 5.1 Option A: App Platform (Easiest)

### Step 1: Create App

```
1. Go to DigitalOcean → Create → Apps
2. Connect GitHub repository
3. Select your auth-system repo
4. DigitalOcean detects Node.js
```

### Step 2: Configure Resources

```
App:
  - Instance Size: Basic ($5/mo) or Pro ($12/mo)
  - Instance Count: 1 (scale later)

Database:
  - Add "Dev Database" → MongoDB
  - Or use MongoDB Atlas (recommended for production)
```

### Step 3: Environment Variables

Add in "Environment Variables" section:

```bash
NODE_ENV=production
DATABASE_URL=${db.DATABASE_URL}  # If using DO database
JWT_ACCESS_SECRET=your-secret
JWT_REFRESH_SECRET=your-secret
ENCRYPTION_KEY=your-32-char-key
# ... other variables
```

### Step 4: Configure Build

In app settings:

```yaml
Build Command: npm run build
Run Command: npm run start:prod
HTTP Port: 3000
Health Check Path: /api/v1/health
```

### Step 5: Deploy

Click "Deploy" and wait for build to complete.

## 5.2 Option B: Droplet with Docker

### Step 1: Create Droplet

```
1. Create → Droplets
2. Choose image: Ubuntu 22.04 LTS
3. Plan: Basic $6/mo (1GB RAM) for testing
        Regular $12/mo (2GB RAM) for production
4. Add SSH key
5. Create Droplet
```

### Step 2: Initial Server Setup

```bash
# SSH into server
ssh root@your-droplet-ip

# Update system
apt update && apt upgrade -y

# Create non-root user
adduser deploy
usermod -aG sudo deploy

# Set up firewall
ufw allow OpenSSH
ufw allow 80
ufw allow 443
ufw enable

# Switch to deploy user
su - deploy
```

### Step 3: Install Docker

```bash
# Install Docker
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER

# Install Docker Compose
sudo apt install docker-compose-plugin -y

# Verify
docker --version
docker compose version
```

### Step 4: Deploy Application

```bash
# Clone repository
git clone https://github.com/yourusername/auth-system.git
cd auth-system

# Create environment file
cp .env.docker .env
nano .env  # Edit with production values

# Start services
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d

# Check status
docker compose ps
```

### Step 5: Set Up Nginx Reverse Proxy

```bash
# Install Nginx
sudo apt install nginx -y

# Create config
sudo nano /etc/nginx/sites-available/auth-api
```

```nginx
server {
    listen 80;
    server_name api.yourdomain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

```bash
# Enable site
sudo ln -s /etc/nginx/sites-available/auth-api /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

### Step 6: Set Up SSL with Certbot

```bash
# Install Certbot
sudo apt install certbot python3-certbot-nginx -y

# Get certificate
sudo certbot --nginx -d api.yourdomain.com

# Auto-renewal is set up automatically
```

---

# 6. AWS Deployment

## 6.1 Option A: Elastic Beanstalk (Easiest AWS)

### Step 1: Install EB CLI

```bash
pip install awsebcli
eb init
```

### Step 2: Create `.ebextensions`

Create `.ebextensions/nodecommand.config`:

```yaml
option_settings:
  aws:elasticbeanstalk:container:nodejs:
    NodeCommand: "npm run start:prod"
  aws:elasticbeanstalk:application:environment:
    NODE_ENV: production
    PORT: 8080
```

### Step 3: Create `Procfile`

```
web: npm run start:prod
```

### Step 4: Deploy

```bash
eb init -p node.js auth-system
eb create auth-system-prod
eb setenv NODE_ENV=production DATABASE_URL=your-url JWT_ACCESS_SECRET=xxx
eb deploy
```

## 6.2 Option B: ECS with Fargate

### Step 1: Push to ECR

```bash
# Authenticate Docker to ECR
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin your-account.dkr.ecr.us-east-1.amazonaws.com

# Build and push
docker build -t auth-system .
docker tag auth-system:latest your-account.dkr.ecr.us-east-1.amazonaws.com/auth-system:latest
docker push your-account.dkr.ecr.us-east-1.amazonaws.com/auth-system:latest
```

### Step 2: Create Task Definition

```json
{
  "family": "auth-system",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "256",
  "memory": "512",
  "containerDefinitions": [
    {
      "name": "auth-api",
      "image": "your-account.dkr.ecr.us-east-1.amazonaws.com/auth-system:latest",
      "portMappings": [
        {
          "containerPort": 3000,
          "protocol": "tcp"
        }
      ],
      "environment": [
        { "name": "NODE_ENV", "value": "production" },
        { "name": "PORT", "value": "3000" }
      ],
      "secrets": [
        {
          "name": "DATABASE_URL",
          "valueFrom": "arn:aws:secretsmanager:..."
        },
        {
          "name": "JWT_ACCESS_SECRET",
          "valueFrom": "arn:aws:secretsmanager:..."
        }
      ],
      "healthCheck": {
        "command": ["CMD-SHELL", "wget -q --spider http://localhost:3000/api/v1/health || exit 1"],
        "interval": 30,
        "timeout": 5,
        "retries": 3
      },
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/auth-system",
          "awslogs-region": "us-east-1",
          "awslogs-stream-prefix": "ecs"
        }
      }
    }
  ]
}
```

### Step 3: Create Service

```bash
aws ecs create-service \
  --cluster your-cluster \
  --service-name auth-system \
  --task-definition auth-system:1 \
  --desired-count 2 \
  --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[subnet-xxx],securityGroups=[sg-xxx],assignPublicIp=ENABLED}"
```

## 6.3 Option C: Lambda with API Gateway

For serverless deployment, see the Serverless Framework approach:

```bash
npm install -g serverless
npm install @nestjs/platform-express aws-lambda aws-serverless-express
```

Create `serverless.yml`:

```yaml
service: auth-system

provider:
  name: aws
  runtime: nodejs18.x
  region: us-east-1
  environment:
    NODE_ENV: production
    DATABASE_URL: ${ssm:/auth-system/database-url}
    JWT_ACCESS_SECRET: ${ssm:/auth-system/jwt-access-secret}

functions:
  main:
    handler: dist/lambda.handler
    events:
      - http:
          method: any
          path: /{proxy+}
    timeout: 30
    memorySize: 512

plugins:
  - serverless-offline
```

---

# 7. Render Deployment

## 7.1 Step-by-Step

### Step 1: Create Account

Go to [render.com](https://render.com) and sign up.

### Step 2: Create Web Service

```
1. New → Web Service
2. Connect GitHub repository
3. Configure:
   - Name: auth-system
   - Region: Oregon (or nearest)
   - Branch: main
   - Runtime: Node
   - Build Command: npm install && npm run build
   - Start Command: npm run start:prod
```

### Step 3: Add Environment Variables

```bash
NODE_ENV=production
DATABASE_URL=your-mongodb-url
JWT_ACCESS_SECRET=your-secret
JWT_REFRESH_SECRET=your-secret
ENCRYPTION_KEY=your-32-char-key
# ... other variables
```

### Step 4: Add MongoDB

Option A: Use Render's managed MongoDB (limited)
Option B: Use MongoDB Atlas (recommended)

### Step 5: Configure Health Check

```
Health Check Path: /api/v1/health
```

### Step 6: Deploy

Render auto-deploys on push to main branch.

## 7.2 render.yaml (Infrastructure as Code)

```yaml
services:
  - type: web
    name: auth-system
    env: node
    region: oregon
    plan: starter
    buildCommand: npm install && npm run build
    startCommand: npm run start:prod
    healthCheckPath: /api/v1/health
    envVars:
      - key: NODE_ENV
        value: production
      - key: DATABASE_URL
        fromDatabase:
          name: auth-db
          property: connectionString
      - key: JWT_ACCESS_SECRET
        generateValue: true
      - key: JWT_REFRESH_SECRET
        generateValue: true

databases:
  - name: auth-db
    databaseName: auth_system
    plan: starter
```

---

# 8. Fly.io Deployment

## 8.1 Overview

Fly.io is great for global distribution with edge deployments.

## 8.2 Step-by-Step

### Step 1: Install flyctl

```bash
# macOS
brew install flyctl

# Linux
curl -L https://fly.io/install.sh | sh

# Login
fly auth login
```

### Step 2: Launch App

```bash
cd auth-system
fly launch
```

Follow prompts:
- App name: auth-system
- Region: Choose nearest
- PostgreSQL: No (we use MongoDB)
- Redis: Yes (optional)

### Step 3: Configure fly.toml

```toml
app = "auth-system"
primary_region = "ord"

[build]
  dockerfile = "Dockerfile"

[env]
  NODE_ENV = "production"
  PORT = "8080"

[http_service]
  internal_port = 8080
  force_https = true
  auto_stop_machines = true
  auto_start_machines = true
  min_machines_running = 1

[[http_service.checks]]
  path = "/api/v1/health"
  interval = "30s"
  timeout = "5s"
  grace_period = "10s"

[[vm]]
  cpu_kind = "shared"
  cpus = 1
  memory_mb = 512
```

### Step 4: Set Secrets

```bash
fly secrets set DATABASE_URL="mongodb+srv://..."
fly secrets set JWT_ACCESS_SECRET="your-secret"
fly secrets set JWT_REFRESH_SECRET="your-secret"
fly secrets set ENCRYPTION_KEY="your-32-char-key"
fly secrets set MAIL_HOST="smtp.sendgrid.net"
fly secrets set MAIL_PASSWORD="SG.xxx"
```

### Step 5: Deploy

```bash
fly deploy
```

### Step 6: Scale Globally

```bash
# Add regions
fly regions add lhr sin syd

# Scale
fly scale count 3 --region ord,lhr,sin
```

---

# 9. VPS Deployment

## 9.1 Ubuntu Server Setup

### Initial Setup

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Install PM2
sudo npm install -g pm2

# Install MongoDB
# (Or use MongoDB Atlas - recommended)
wget -qO - https://www.mongodb.org/static/pgp/server-7.0.asc | sudo apt-key add -
echo "deb [ arch=amd64,arm64 ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/7.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list
sudo apt update
sudo apt install -y mongodb-org
sudo systemctl start mongod
sudo systemctl enable mongod
```

### Deploy Application

```bash
# Clone repository
git clone https://github.com/yourusername/auth-system.git
cd auth-system

# Install dependencies
npm ci --production

# Build
npm run build

# Create environment file
cp .env.example .env
nano .env  # Edit with production values

# Start with PM2
pm2 start dist/main.js --name auth-system

# Save PM2 configuration
pm2 save

# Set up startup script
pm2 startup
```

### PM2 Ecosystem File

Create `ecosystem.config.js`:

```javascript
module.exports = {
  apps: [
    {
      name: 'auth-system',
      script: 'dist/main.js',
      instances: 'max',
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      env_file: '.env',
      max_memory_restart: '500M',
      error_file: './logs/error.log',
      out_file: './logs/output.log',
      merge_logs: true,
      time: true,
    },
  ],
};
```

```bash
# Start with ecosystem file
pm2 start ecosystem.config.js
```

### Nginx Configuration

```nginx
upstream auth_backend {
    server 127.0.0.1:3000;
    keepalive 64;
}

server {
    listen 80;
    server_name api.yourdomain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name api.yourdomain.com;

    ssl_certificate /etc/letsencrypt/live/api.yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.yourdomain.com/privkey.pem;

    # SSL configuration
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256;
    ssl_prefer_server_ciphers off;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    # Gzip
    gzip on;
    gzip_types application/json;

    location / {
        proxy_pass http://auth_backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 60s;
        proxy_connect_timeout 60s;
    }

    # Health check (no logging)
    location /api/v1/health {
        proxy_pass http://auth_backend;
        access_log off;
    }
}
```

---

# 10. Environment Configuration

## 10.1 Complete Production .env

```bash
# ============================================================================
# PRODUCTION ENVIRONMENT CONFIGURATION
# ============================================================================

# ----------------------------------------------------------------------------
# Application
# ----------------------------------------------------------------------------
NODE_ENV=production
PORT=3000
APP_NAME=AuthSystem
APP_URL=https://api.yourdomain.com
API_PREFIX=api/v1

# ----------------------------------------------------------------------------
# Database
# ----------------------------------------------------------------------------
# MongoDB Atlas (recommended for production)
DATABASE_URL=mongodb+srv://username:password@cluster.xxxxx.mongodb.net/auth_system?retryWrites=true&w=majority

# ----------------------------------------------------------------------------
# Redis (optional but recommended)
# ----------------------------------------------------------------------------
REDIS_HOST=your-redis-host.cache.amazonaws.com
REDIS_PORT=6379
REDIS_PASSWORD=your-redis-password
REDIS_TLS=true

# ----------------------------------------------------------------------------
# JWT Secrets
# Generate with: openssl rand -base64 64
# ----------------------------------------------------------------------------
JWT_ACCESS_SECRET=KjH8kL9mN0pQ1rS2tU3vW4xY5zA6bC7dE8fG9hI0jK1lM2nO3pQ4rS5tU6vW7xY8z
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_SECRET=A1bC2dE3fG4hI5jK6lM7nO8pQ9rS0tU1vW2xY3zA4bC5dE6fG7hI8jK9lM0nO1pQ2
JWT_REFRESH_EXPIRES_IN=7d
JWT_ISSUER=your-company-name

# ----------------------------------------------------------------------------
# Security
# ----------------------------------------------------------------------------
HASH_ROUNDS=12
LOCKOUT_ATTEMPTS=5
LOCKOUT_DURATION_MINUTES=15

# AES-256 encryption key (exactly 32 characters)
ENCRYPTION_KEY=YourSecure32CharacterKeyHere!!!

# Rate limiting
RATE_LIMIT_TTL=60
RATE_LIMIT_MAX=100

# CORS (comma-separated, no spaces)
CORS_ORIGINS=https://yourdomain.com,https://app.yourdomain.com

# ----------------------------------------------------------------------------
# Email (SendGrid recommended)
# ----------------------------------------------------------------------------
MAIL_HOST=smtp.sendgrid.net
MAIL_PORT=587
MAIL_USER=apikey
MAIL_PASSWORD=SG.xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
MAIL_FROM=noreply@yourdomain.com

# ----------------------------------------------------------------------------
# OAuth (Optional)
# ----------------------------------------------------------------------------
GOOGLE_CLIENT_ID=xxxxx.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-xxxxxxxxxxxxx
GOOGLE_CALLBACK_URL=https://api.yourdomain.com/api/v1/oauth/google/callback

# ----------------------------------------------------------------------------
# Logging (Optional - for external services)
# ----------------------------------------------------------------------------
# SENTRY_DSN=https://xxx@xxx.ingest.sentry.io/xxx
# LOGTAIL_TOKEN=xxx
```

## 10.2 Secret Management

### Option 1: Platform Secrets

Most platforms have built-in secret management:
- Railway: Variables tab
- Render: Environment tab
- AWS: Secrets Manager / Parameter Store
- Fly.io: `fly secrets set`

### Option 2: HashiCorp Vault

```bash
# Store secret
vault kv put secret/auth-system JWT_ACCESS_SECRET=xxx

# Retrieve in app
const secret = await vault.read('secret/auth-system');
```

### Option 3: dotenv-vault

```bash
npm install dotenv-vault

# Encrypt .env
npx dotenv-vault local-encrypt

# In production, set DOTENV_KEY
DOTENV_KEY=dotenv://:key_xxx@dotenv.org/vault/.env.vault?environment=production
```

---

# 11. Database Setup

## 11.1 MongoDB Atlas (Recommended)

### Step 1: Create Cluster

```
1. Go to mongodb.com/atlas
2. Create free tier cluster (M0)
3. Choose cloud provider and region
4. Create cluster
```

### Step 2: Configure Access

```
1. Database Access → Add New Database User
   - Username: auth_system_user
   - Password: (generate strong password)
   - Roles: Read and write to any database

2. Network Access → Add IP Address
   - For development: Add current IP
   - For production: Add server IP or 0.0.0.0/0 (with strong auth)
```

### Step 3: Get Connection String

```
1. Click "Connect"
2. Choose "Connect your application"
3. Copy connection string
4. Replace <password> with your password
```

### Step 4: Create Indexes

```bash
# Connect with mongosh
mongosh "mongodb+srv://cluster.xxxxx.mongodb.net/auth_system"

# Run index creation (or use fresh-start script)
db.users.createIndex({ email: 1 }, { unique: true });
db.sessions.createIndex({ userId: 1, status: 1 });
db.sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
# ... more indexes (see fresh-start.ts)
```

## 11.2 Self-Hosted MongoDB

### Docker (Development)

Included in docker-compose.yml

### Production on VPS

```bash
# Install MongoDB 7
wget -qO - https://www.mongodb.org/static/pgp/server-7.0.asc | sudo apt-key add -
echo "deb [ arch=amd64,arm64 ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/7.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list
sudo apt update
sudo apt install -y mongodb-org

# Enable authentication
sudo nano /etc/mongod.conf
```

```yaml
# /etc/mongod.conf
security:
  authorization: enabled

net:
  port: 27017
  bindIp: 127.0.0.1  # Only localhost, or your private IP
```

```bash
# Create admin user
mongosh

use admin
db.createUser({
  user: "admin",
  pwd: "your-strong-password",
  roles: ["root"]
})

use auth_system
db.createUser({
  user: "auth_app",
  pwd: "app-password",
  roles: [{ role: "readWrite", db: "auth_system" }]
})

# Restart MongoDB
sudo systemctl restart mongod
```

---

# 12. SSL/TLS Configuration

## 12.1 Let's Encrypt (Free)

### Certbot with Nginx

```bash
# Install Certbot
sudo apt install certbot python3-certbot-nginx -y

# Get certificate
sudo certbot --nginx -d api.yourdomain.com

# Auto-renewal (already set up)
sudo certbot renew --dry-run
```

### Certbot with Standalone

```bash
# Stop your web server first
sudo certbot certonly --standalone -d api.yourdomain.com
```

## 12.2 Cloudflare (Recommended)

```
1. Add domain to Cloudflare
2. Update nameservers at registrar
3. Enable "Full (strict)" SSL/TLS
4. Cloudflare handles SSL termination
```

Benefits:
- Free SSL
- DDoS protection
- CDN caching
- Rate limiting

## 12.3 AWS Certificate Manager

```bash
# Request certificate (free for AWS services)
aws acm request-certificate \
  --domain-name api.yourdomain.com \
  --validation-method DNS

# Use with ALB, CloudFront, or API Gateway
```

---

# 13. Monitoring & Logging

## 13.1 Health Checks

The system includes health check endpoints:

```
GET /api/v1/health          # Basic (for load balancers)
GET /api/v1/health/detailed # Full status with DB check
GET /api/v1/health/live     # Kubernetes liveness
GET /api/v1/health/ready    # Kubernetes readiness
```

## 13.2 Application Monitoring

### Option 1: PM2 Monitoring

```bash
# Built-in monitoring
pm2 monit

# PM2 Plus (cloud dashboard)
pm2 plus
```

### Option 2: Sentry (Error Tracking)

```bash
npm install @sentry/node
```

```typescript
// main.ts
import * as Sentry from '@sentry/node';

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV,
});
```

### Option 3: Datadog

```bash
npm install dd-trace
```

```typescript
// At the very top of main.ts
import tracer from 'dd-trace';
tracer.init();
```

## 13.3 Log Aggregation

### Option 1: Logtail/Better Stack

```bash
npm install @logtail/node @logtail/winston
```

### Option 2: AWS CloudWatch

```bash
npm install winston-cloudwatch
```

### Option 3: ELK Stack (Self-hosted)

Use Filebeat to ship logs to Elasticsearch.

## 13.4 Uptime Monitoring

Free options:
- UptimeRobot (50 monitors free)
- Better Uptime (10 monitors free)
- Pingdom (1 monitor free)

Configure to check:
- `https://api.yourdomain.com/api/v1/health`
- Alert on failures

---

# 14. Scaling Strategies

## 14.1 Horizontal Scaling

### Docker Compose

```bash
docker-compose up -d --scale app=3
```

### PM2 Cluster Mode

```bash
pm2 start dist/main.js -i max  # Uses all CPU cores
```

### Kubernetes

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: auth-system
spec:
  replicas: 3
  selector:
    matchLabels:
      app: auth-system
  template:
    spec:
      containers:
      - name: auth-system
        image: your-registry/auth-system:latest
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
          limits:
            memory: "512Mi"
            cpu: "500m"
```

## 14.2 Database Scaling

### MongoDB Atlas

```
1. Upgrade cluster tier
2. Enable auto-scaling
3. Add read replicas for read-heavy workloads
```

### Indexes are Critical

Ensure all indexes are created:
```bash
npm run db:index
# or
docker-compose exec app npx ts-node scripts/fresh-start.ts
```

## 14.3 Caching with Redis

Add Redis for:
- Rate limiting (distributed)
- Session caching
- Token blacklisting

```typescript
// Already configured in docker-compose.yml
// Add to your services as needed
```

---

# 15. Backup & Recovery

## 15.1 MongoDB Backups

### Atlas (Automatic)

```
1. Go to cluster → Backup
2. Enable continuous backup
3. Set retention policy
4. Configure point-in-time recovery
```

### Self-Hosted

```bash
# Create backup
mongodump --uri="mongodb://localhost:27017/auth_system" --out=/backup/$(date +%Y%m%d)

# Restore backup
mongorestore --uri="mongodb://localhost:27017/auth_system" /backup/20240115/auth_system

# Automated with cron
0 2 * * * /usr/bin/mongodump --uri="..." --out=/backup/$(date +\%Y\%m\%d) && find /backup -mtime +7 -delete
```

## 15.2 Application Backups

```bash
# Backup environment and configs
tar -czvf config-backup-$(date +%Y%m%d).tar.gz .env ecosystem.config.js nginx/

# Store securely (encrypted)
gpg -c config-backup-*.tar.gz
```

## 15.3 Disaster Recovery Plan

```
1. Database failure:
   - Atlas: Automatic failover to secondary
   - Self-hosted: Restore from backup, update connection string

2. Application failure:
   - Docker: docker-compose up -d
   - PM2: pm2 resurrect
   - Platform: Automatic restart

3. Complete server failure:
   - Provision new server
   - Restore database from backup
   - Deploy application
   - Update DNS
```

---

# 16. Security Hardening

## 16.1 Server Security

```bash
# Disable root login
sudo nano /etc/ssh/sshd_config
# Set: PermitRootLogin no

# Use SSH keys only
# Set: PasswordAuthentication no

# Install fail2ban
sudo apt install fail2ban -y
sudo systemctl enable fail2ban
```

## 16.2 Application Security

### Helmet Middleware

```typescript
// main.ts
import helmet from 'helmet';
app.use(helmet());
```

### Rate Limiting

```typescript
// Already configured, verify limits
RATE_LIMIT_TTL=60
RATE_LIMIT_MAX=100
```

### CORS Configuration

```typescript
app.enableCors({
  origin: process.env.CORS_ORIGINS?.split(','),
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
});
```

## 16.3 Security Checklist

```
□ HTTPS enforced (redirect HTTP → HTTPS)
□ Strong JWT secrets (64+ characters)
□ Database authentication enabled
□ Firewall configured (only needed ports)
□ SSH key authentication only
□ Rate limiting enabled
□ CORS restricted to frontend domains
□ Security headers (Helmet)
□ Dependencies updated (npm audit)
□ Environment variables secured (not in code)
□ Logging enabled (for audit trail)
□ Backups configured and tested
```

---

# 17. Troubleshooting

## 17.1 Common Issues

### Application Won't Start

```bash
# Check logs
docker-compose logs app
# or
pm2 logs auth-system

# Common causes:
# 1. Missing environment variables
# 2. Database connection failed
# 3. Port already in use
```

### Database Connection Failed

```bash
# Test connection
mongosh "your-connection-string"

# Common causes:
# 1. Wrong credentials
# 2. IP not whitelisted (Atlas)
# 3. MongoDB not running
# 4. Network/firewall issues
```

### JWT Errors

```
# "jwt malformed"
- Check Authorization header format: "Bearer <token>"
- Ensure no extra whitespace

# "jwt expired"
- Token expired, refresh it
- Check server time is correct

# "invalid signature"
- JWT_ACCESS_SECRET changed
- Token from different environment
```

### CORS Errors

```bash
# Check CORS_ORIGINS includes your frontend URL
# No trailing slashes
# Protocol must match (http vs https)
```

### Rate Limit Exceeded

```bash
# Wait for TTL to expire, or
# Increase RATE_LIMIT_MAX temporarily for debugging
```

## 17.2 Debug Mode

```bash
# Enable verbose logging
DEBUG=* npm run start:dev

# Or set in .env
LOG_LEVEL=debug
```

## 17.3 Health Check Commands

```bash
# Basic health
curl https://api.yourdomain.com/api/v1/health

# Detailed health
curl https://api.yourdomain.com/api/v1/health/detailed

# Test authentication
curl -X POST https://api.yourdomain.com/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"Admin@123456"}'
```

## 17.4 Getting Help

```
1. Check application logs
2. Check database connection
3. Verify environment variables
4. Test endpoints with curl
5. Check platform status pages
6. Review recent changes
7. Search GitHub issues
8. Ask in Discord/Slack communities
```

---

# Quick Reference

## Deployment Commands

```bash
# Docker
docker-compose up -d
docker-compose logs -f app
docker-compose down

# Railway
railway up
railway logs

# Fly.io
fly deploy
fly logs
fly status

# PM2
pm2 start ecosystem.config.js
pm2 logs
pm2 monit
```

## URLs After Deployment

```
API:         https://api.yourdomain.com
Swagger:     https://api.yourdomain.com/api/docs
Health:      https://api.yourdomain.com/api/v1/health
```

---

*Document Version: 1.0*
*Last Updated: January 2025*
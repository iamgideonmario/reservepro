# Calendly Clone - Deployment & Hosting Guide

## Table of Contents
1. [Prerequisites](#prerequisites)
2. [Local Development Setup](#local-development-setup)
3. [Environment Configuration](#environment-configuration)
4. [Deployment Options](#deployment-options)
5. [Database Setup](#database-setup)
6. [Production Checklist](#production-checklist)
7. [Troubleshooting](#troubleshooting)

---

## Prerequisites

### Required Software
- **Node.js** v18+ (for frontend)
- **Python** 3.10+ (for backend)
- **MongoDB** 5.0+ (database)
- **Git** (version control)

### Recommended Tools
- **Docker** & Docker Compose (containerized deployment)
- **nginx** (reverse proxy for production)
- **PM2** or **Supervisor** (process management)

---

## Local Development Setup

### 1. Clone the Repository
```bash
git clone <your-repo-url>
cd calendly-clone
```

### 2. Backend Setup
```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Create .env file
cp .env.example .env
# Edit .env with your configuration

# Start the server
uvicorn server:app --host 0.0.0.0 --port 8001 --reload
```

### 3. Frontend Setup
```bash
cd frontend

# Install dependencies
yarn install

# Create .env file
cp .env.example .env
# Edit .env with your configuration

# Start development server
yarn start
```

### 4. Verify Setup
- Frontend: http://localhost:3000
- Backend API: http://localhost:8001/api/
- API Docs: http://localhost:8001/docs

---

## Environment Configuration

### Backend Environment Variables (`/backend/.env`)

```env
# MongoDB Connection
MONGO_URL=mongodb://localhost:27017
DB_NAME=calendly_clone

# CORS Configuration (comma-separated origins)
CORS_ORIGINS=http://localhost:3000,https://yourdomain.com

# Optional: Email Service (when ready to integrate)
# EMAIL_SERVICE=resend
# RESEND_API_KEY=your_api_key
# FROM_EMAIL=noreply@yourdomain.com
```

### Frontend Environment Variables (`/frontend/.env`)

```env
# Backend API URL (no trailing slash)
REACT_APP_BACKEND_URL=http://localhost:8001

# WebSocket configuration (for development behind proxy)
WDS_SOCKET_PORT=443

# Optional: Analytics
# REACT_APP_GA_ID=UA-XXXXXXXXX
```

### Environment-Specific Configurations

| Variable | Development | Production |
|----------|-------------|------------|
| `MONGO_URL` | `mongodb://localhost:27017` | `mongodb+srv://user:pass@cluster.mongodb.net` |
| `REACT_APP_BACKEND_URL` | `http://localhost:8001` | `https://api.yourdomain.com` |
| `CORS_ORIGINS` | `http://localhost:3000` | `https://yourdomain.com` |

---

## Deployment Options

### Option 1: Emergent Platform (Recommended - Current Setup)

Your app is already configured for Emergent deployment:

1. **Push to GitHub** - Connect your repository
2. **Deploy** - Emergent auto-builds and deploys
3. **Environment** - Set variables in Emergent dashboard

```bash
# Your app URLs on Emergent:
# Frontend: https://reserve-pro-27.preview.emergentagent.com
# Backend: https://reserve-pro-27.preview.emergentagent.com/api/
```

### Option 2: Docker Deployment

#### Dockerfile (Backend)
```dockerfile
# /backend/Dockerfile
FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8001

CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8001"]
```

#### Dockerfile (Frontend)
```dockerfile
# /frontend/Dockerfile
FROM node:18-alpine as build

WORKDIR /app

COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile

COPY . .

ARG REACT_APP_BACKEND_URL
ENV REACT_APP_BACKEND_URL=$REACT_APP_BACKEND_URL

RUN yarn build

FROM nginx:alpine
COPY --from=build /app/build /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

#### Docker Compose
```yaml
# docker-compose.yml
version: '3.8'

services:
  mongodb:
    image: mongo:6
    restart: always
    volumes:
      - mongo_data:/data/db
    environment:
      MONGO_INITDB_DATABASE: calendly_clone

  backend:
    build: ./backend
    restart: always
    ports:
      - "8001:8001"
    environment:
      - MONGO_URL=mongodb://mongodb:27017
      - DB_NAME=calendly_clone
      - CORS_ORIGINS=http://localhost:3000,https://yourdomain.com
    depends_on:
      - mongodb

  frontend:
    build:
      context: ./frontend
      args:
        REACT_APP_BACKEND_URL: https://api.yourdomain.com
    restart: always
    ports:
      - "3000:80"
    depends_on:
      - backend

volumes:
  mongo_data:
```

#### Deploy with Docker Compose
```bash
# Build and start all services
docker-compose up -d --build

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

### Option 3: Cloud Platform Deployment

#### AWS (EC2 + DocumentDB)

1. **Launch EC2 Instance**
   ```bash
   # Install dependencies
   sudo yum update -y
   sudo yum install -y docker git
   sudo systemctl start docker
   sudo usermod -aG docker ec2-user
   ```

2. **Setup DocumentDB** (MongoDB-compatible)
   - Create cluster in AWS Console
   - Note connection string

3. **Deploy Application**
   ```bash
   git clone <repo>
   cd calendly-clone
   
   # Set environment variables
   export MONGO_URL="mongodb://user:pass@docdb-cluster.amazonaws.com:27017/?tls=true"
   export DB_NAME="calendly_clone"
   
   docker-compose up -d
   ```

4. **Setup Load Balancer** (ALB)
   - Target group: EC2 instance
   - Listener: HTTPS → HTTP:3000

#### Google Cloud Platform (Cloud Run)

1. **Build and Push Images**
   ```bash
   # Backend
   gcloud builds submit --tag gcr.io/PROJECT_ID/calendly-backend ./backend
   
   # Frontend
   gcloud builds submit --tag gcr.io/PROJECT_ID/calendly-frontend ./frontend
   ```

2. **Deploy to Cloud Run**
   ```bash
   # Backend
   gcloud run deploy calendly-backend \
     --image gcr.io/PROJECT_ID/calendly-backend \
     --platform managed \
     --set-env-vars "MONGO_URL=mongodb+srv://..." \
     --set-env-vars "DB_NAME=calendly_clone"
   
   # Frontend
   gcloud run deploy calendly-frontend \
     --image gcr.io/PROJECT_ID/calendly-frontend \
     --platform managed
   ```

#### DigitalOcean (App Platform)

1. **Create App** from GitHub repo
2. **Configure Components**:
   - Backend: Python service, port 8001
   - Frontend: Static site with build command `yarn build`
3. **Add Database**: MongoDB cluster
4. **Set Environment Variables** in dashboard

#### Vercel (Frontend) + Railway (Backend)

**Frontend on Vercel:**
```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
cd frontend
vercel --prod
```

**Backend on Railway:**
1. Connect GitHub repo
2. Select `/backend` as root directory
3. Add environment variables
4. Deploy

### Option 4: VPS Deployment (Ubuntu)

```bash
# 1. Update system
sudo apt update && sudo apt upgrade -y

# 2. Install dependencies
sudo apt install -y python3-pip python3-venv nodejs npm nginx certbot

# 3. Install MongoDB
wget -qO - https://www.mongodb.org/static/pgp/server-6.0.asc | sudo apt-key add -
echo "deb [ arch=amd64,arm64 ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/6.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-6.0.list
sudo apt update && sudo apt install -y mongodb-org
sudo systemctl start mongod && sudo systemctl enable mongod

# 4. Clone and setup backend
cd /var/www
git clone <repo> calendly
cd calendly/backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# 5. Create systemd service for backend
sudo tee /etc/systemd/system/calendly-backend.service << EOF
[Unit]
Description=Calendly Backend
After=network.target

[Service]
User=www-data
WorkingDirectory=/var/www/calendly/backend
Environment="MONGO_URL=mongodb://localhost:27017"
Environment="DB_NAME=calendly_clone"
ExecStart=/var/www/calendly/backend/venv/bin/uvicorn server:app --host 0.0.0.0 --port 8001
Restart=always

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl enable calendly-backend
sudo systemctl start calendly-backend

# 6. Build frontend
cd /var/www/calendly/frontend
npm install -g yarn
yarn install
REACT_APP_BACKEND_URL=https://api.yourdomain.com yarn build

# 7. Configure Nginx
sudo tee /etc/nginx/sites-available/calendly << EOF
server {
    listen 80;
    server_name yourdomain.com;
    
    location / {
        root /var/www/calendly/frontend/build;
        try_files \$uri \$uri/ /index.html;
    }
}

server {
    listen 80;
    server_name api.yourdomain.com;
    
    location / {
        proxy_pass http://127.0.0.1:8001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_cache_bypass \$http_upgrade;
    }
}
EOF

sudo ln -s /etc/nginx/sites-available/calendly /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# 8. Setup SSL with Let's Encrypt
sudo certbot --nginx -d yourdomain.com -d api.yourdomain.com
```

---

## Database Setup

### MongoDB Atlas (Cloud - Recommended for Production)

1. **Create Account** at [mongodb.com/atlas](https://mongodb.com/atlas)

2. **Create Cluster**
   - Choose provider (AWS/GCP/Azure)
   - Select region closest to users
   - Choose tier (M0 free tier for testing)

3. **Configure Access**
   - Database Access: Create user with readWrite permissions
   - Network Access: Add IP whitelist (or 0.0.0.0/0 for any)

4. **Get Connection String**
   ```
   mongodb+srv://username:password@cluster.mongodb.net/calendly_clone?retryWrites=true&w=majority
   ```

### Database Indexes (Performance)

```javascript
// Connect to MongoDB shell
mongosh "mongodb://localhost:27017/calendly_clone"

// Create indexes for optimal query performance
db.hosts.createIndex({ "slug": 1 }, { unique: true })
db.hosts.createIndex({ "email": 1 })
db.bookings.createIndex({ "host_id": 1, "date": 1 })
db.bookings.createIndex({ "guest_email": 1 })
db.mock_emails.createIndex({ "sent_at": -1 })
```

### Backup Strategy

```bash
# Manual backup
mongodump --uri="mongodb://localhost:27017/calendly_clone" --out=/backup/$(date +%Y%m%d)

# Restore from backup
mongorestore --uri="mongodb://localhost:27017" /backup/20240101/calendly_clone

# Automated daily backup (cron)
0 2 * * * mongodump --uri="$MONGO_URL" --out=/backup/$(date +\%Y\%m\%d) && find /backup -mtime +7 -delete
```

---

## Production Checklist

### Security
- [ ] Enable HTTPS (SSL/TLS certificates)
- [ ] Set restrictive CORS origins
- [ ] Use environment variables for secrets
- [ ] Enable MongoDB authentication
- [ ] Setup firewall rules (allow only 80, 443, 22)
- [ ] Regular security updates

### Performance
- [ ] Enable gzip compression in Nginx
- [ ] Setup CDN for static assets (CloudFlare, AWS CloudFront)
- [ ] Create database indexes
- [ ] Enable MongoDB connection pooling
- [ ] Frontend build optimization (already minified)

### Monitoring
- [ ] Setup application logging (Winston, Python logging)
- [ ] Configure error tracking (Sentry)
- [ ] Setup uptime monitoring (UptimeRobot, Pingdom)
- [ ] Database monitoring (MongoDB Atlas has built-in)
- [ ] Setup alerts for high CPU/memory

### Scaling
- [ ] Horizontal scaling: Multiple backend instances behind load balancer
- [ ] Database: MongoDB replica set or Atlas auto-scaling
- [ ] Caching: Redis for session/frequent queries
- [ ] Queue: Background job processing for emails (Celery/Bull)

### Nginx Production Config
```nginx
# /etc/nginx/sites-available/calendly
server {
    listen 443 ssl http2;
    server_name yourdomain.com;
    
    ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
    
    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    
    # Gzip
    gzip on;
    gzip_types text/plain text/css application/json application/javascript;
    
    location / {
        root /var/www/calendly/frontend/build;
        try_files $uri $uri/ /index.html;
        
        # Cache static assets
        location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg)$ {
            expires 1y;
            add_header Cache-Control "public, immutable";
        }
    }
}

server {
    listen 443 ssl http2;
    server_name api.yourdomain.com;
    
    ssl_certificate /etc/letsencrypt/live/api.yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.yourdomain.com/privkey.pem;
    
    location / {
        proxy_pass http://127.0.0.1:8001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # Timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
}

# Redirect HTTP to HTTPS
server {
    listen 80;
    server_name yourdomain.com api.yourdomain.com;
    return 301 https://$server_name$request_uri;
}
```

---

## Troubleshooting

### Common Issues

#### Backend won't start
```bash
# Check logs
sudo journalctl -u calendly-backend -f

# Common fixes:
# 1. MongoDB not running
sudo systemctl status mongod

# 2. Port already in use
lsof -i :8001
kill -9 <PID>

# 3. Missing dependencies
pip install -r requirements.txt
```

#### Frontend build fails
```bash
# Clear cache and reinstall
rm -rf node_modules yarn.lock
yarn install

# Check Node version (needs v18+)
node --version
```

#### MongoDB connection issues
```bash
# Test connection
mongosh "mongodb://localhost:27017"

# Check if MongoDB is running
sudo systemctl status mongod

# View MongoDB logs
sudo tail -f /var/log/mongodb/mongod.log
```

#### CORS errors
```bash
# Verify CORS_ORIGINS includes your frontend domain
# In backend/.env:
CORS_ORIGINS=https://yourdomain.com,http://localhost:3000
```

#### SSL certificate issues
```bash
# Renew certificates
sudo certbot renew

# Test certificate
openssl s_client -connect yourdomain.com:443 -servername yourdomain.com
```

### Health Checks

```bash
# Backend health
curl https://api.yourdomain.com/api/

# Frontend health
curl -I https://yourdomain.com

# MongoDB health
mongosh --eval "db.adminCommand('ping')"
```

---

## Quick Reference Commands

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f backend
tail -f /var/log/nginx/error.log

# Restart services
sudo systemctl restart calendly-backend
sudo systemctl reload nginx

# Database backup
mongodump --uri="$MONGO_URL" --out=/backup/$(date +%Y%m%d)

# SSL renewal
sudo certbot renew --dry-run

# Update application
git pull origin main
docker-compose up -d --build
# OR for VPS:
cd /var/www/calendly && git pull && sudo systemctl restart calendly-backend
```

---

## Support

For deployment issues on Emergent platform, use the in-app support or contact support@emergent.sh

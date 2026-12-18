# FindIt - AI-Powered Smart Lost & Found Portal

FindIt is a full-stack MERN lost-and-found portal for colleges and communities. It supports report management, protected claims, image uploads, notifications, role-based administration, and an explainable smart matching engine.

## Technology

- React, Vite, React Router, Axios, Lucide
- Node.js, Express, Mongoose
- MongoDB Atlas
- JWT, bcrypt, Helmet, Multer, express-validator

## Setup

### 1. MongoDB Atlas

1. Create a free Atlas cluster.
2. Create a database user and set a database password.
3. Allow the IP address used by this development machine in Network Access.
4. Copy the cluster connection string and replace `<username>`, `<password>`, and `<database>`.

### 2. Backend

```powershell
cd backend
Copy-Item .env.example .env
# Edit .env and set MONGO_URI and a secure JWT_SECRET
npm run dev
```

The API runs at `http://localhost:5000`.

### 3. Frontend

```powershell
cd frontend
Copy-Item .env.example .env
npm run dev
```

Open `http://localhost:5173`.

## Smart Match vision provider

The Smart Match feature uses an external Hugging Face Inference provider. It is genuinely
disabled until credentials and provider settings are configured:

```text
IMAGE_ANALYSIS_PROVIDER=huggingface
HF_API_TOKEN=your_huggingface_token
HF_VISION_MODEL=nlpconnect/vit-gpt2-image-captioning
HF_EMBEDDING_MODEL=sentence-transformers/clip-ViT-B-32
```

Create a token in Hugging Face and add it only to `backend/.env`. Never add the token to
the frontend or commit `.env`.

## Demo seed data

After configuring `backend/.env`, run:

```powershell
cd backend
npm run seed
```

This creates demo users and reports. The demo administrator is `admin@findit.local` with password `Password123!`.

## Matching engine

The modular engine in `backend/services/matchingService.js` calculates:

- Title: 35%
- Description: 25%
- Category: 20%
- Location: 15%
- Date proximity: 5%

Scores are ranked from highest to lowest. Reasons are returned alongside every match. Suggestions do not prove ownership.

## Admin problem management

Administrators can open `/admin/problems` to review Current and Rectified Lost/Found
reports. A found report can be closed only after an administrator has reviewed and
approved a claim. Case closure records the admin, handover time, notes, completed claim,
notification, and return-history entry in a MongoDB transaction. The database must
support transactions (MongoDB Atlas or a replica set). Existing Returned reports remain
visible in Rectified Problems for history.

## API overview

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public |
| GET | `/api/auth/me` | Authenticated |
| GET | `/api/items` | Public |
| POST | `/api/items` | Authenticated |
| GET | `/api/items/:id` | Public |
| PUT | `/api/items/:id` | Owner/Admin |
| DELETE | `/api/items/:id` | Owner/Admin |
| GET | `/api/items/:id/matches` | Authenticated |
| POST | `/api/claims` | Authenticated |
| GET | `/api/claims/my` | Authenticated |
| GET | `/api/claims/:id` | Authorized |
| PATCH | `/api/claims/:id/cancel` | Owner |
| GET | `/api/notifications` | Authenticated |
| PATCH | `/api/notifications/:id/read` | Authenticated |
| GET | `/api/admin/dashboard` | Admin |
| GET | `/api/admin/users` | Admin |
| GET | `/api/admin/reports` | Admin |
| GET | `/api/admin/claims` | Admin |
| PATCH | `/api/admin/claims/:id` | Admin |
| PATCH | `/api/admin/items/:id/status` | Admin |

## Testing

1. Register or seed users.
2. Login and create lost/found reports.
3. Upload images and verify previews.
4. Search and filter reports.
5. Open an item and submit or review a claim.
6. Confirm admin-only routes reject regular users.
7. Verify image, token, validation, and ownership behavior.

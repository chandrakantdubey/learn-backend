# 📚 Learning Backend Engineering — Complete Study Notes

> **Full curriculum notes covering all phases of the Backend Engineer roadmap**
> Node.js · Python · Databases · Auth · System Design · DevOps · AI/LLM

---

# DAY 1 — What is Backend Engineering?

## What is Backend Engineering?
Backend Engineering focuses on building and maintaining the **server-side** of applications — the logic, data, and functionality that users rely on but never see directly.

## Core Concepts

| Concept | Role |
|---------|------|
| **Servers** | Handle incoming requests and return responses |
| **Databases** | Store, retrieve, and manage application data |
| **APIs** | Interface between frontend and backend services |
| **Security** | Authentication, authorization, encryption |

## 5 Key Responsibilities of a Backend Engineer

1. **Build APIs & Services** — Design and develop APIs that handle requests/responses between clients and servers
2. **Manage Data** — Design, store, query, and manage data using databases and caching systems
3. **Ensure Security** — Protect applications through authentication, authorization, and encryption
4. **Ensure Scalability & Performance** — Build systems that handle growth, high traffic, and large data
5. **Integrate & Communicate** — Work with third-party services, frontend teams, and ensure data exchange

## Typical Backend Workflow
```
Client sends request
    → Backend processes business logic
    → Data read/written from database
    → Response sent back to client
```

## Tech You'll Use
- **Languages**: Python, Node.js/JavaScript, Java, Go
- **Databases**: PostgreSQL, MongoDB, Redis
- **APIs**: REST, GraphQL, gRPC
- **Tools**: Docker, Git, Nginx, CI/CD

---

# DAY 2 — Setting Up Your Development Environment

## What You'll Set Up

### 1. Choose Your Language
Pick ONE and go deep:
- **Python** → FastAPI, Django
- **JavaScript/Node.js** → Express, NestJS

### 2. Install Required Tools
```bash
# Essential tools
- VS Code (code editor)
- Git (version control)
- Terminal (bash/zsh)
- Node.js via nvm OR Python via pyenv
- PostgreSQL, MongoDB (databases)
- Postman or Hoppscotch (API testing)
```

### 3. Project Structure — Node.js
```
my-backend-app/
├── src/
│   ├── routes/
│   ├── controllers/
│   ├── models/
│   └── app.js
├── .env              ← Environment variables
├── .gitignore        ← Git ignore rules
├── package.json      ← Dependencies
└── README.md         ← Documentation
```

### 4. Project Structure — Python/FastAPI
```
my-backend-app/
├── app/
│   ├── routers/
│   ├── models/
│   ├── schemas/
│   ├── database.py
│   └── main.py
├── tests/
├── .env
├── .gitignore
├── requirements.txt
└── README.md
```

### 5. Environment Variables (.env)
```env
PORT=3000
DATABASE_URL=postgresql://user:pass@localhost/mydb
MONGO_URI=mongodb://localhost:27017/myapp
JWT_SECRET=your_super_secret_key
NODE_ENV=development
```
> ⚠️ **Never commit `.env` to git. Always add it to `.gitignore`**

### Setup Checklist
- [ ] Language installed (a currently supported Python release or a Node.js Active/Maintenance LTS release; see [official resources](../docs/resources.md))
- [ ] Code editor ready (VS Code + extensions)
- [ ] Git configured (`git config --global user.name`)
- [ ] Database running locally
- [ ] Project created with version control
- [ ] Environment variables set

---

# DAY 3 — Understanding HTTP: Requests, Responses & Methods

## What is HTTP?
**HTTP (HyperText Transfer Protocol)** is the foundation of communication on the web. It defines how clients (browsers, apps) communicate with servers.

```
Client ──── Request ────▶ Server
Client ◀─── Response ─── Server
```

## HTTP Request Anatomy
```
GET /api/users/1 HTTP/1.1          ← Request Line
Host: example.com                  ← Header
Authorization: Bearer abc123       ← Header
Accept: application/json           ← Header
                                   ← Empty line
{ "name": "Alice" }                ← Body (optional)
```

## HTTP Response Anatomy
```
HTTP/1.1 200 OK                    ← Status Line
Content-Type: application/json    ← Header
Content-Length: 72                 ← Header
                                   ← Empty line
{ "id": 1, "name": "Alice" }       ← Body
```

## HTTP Methods (Verbs)

| Method | Purpose | Idempotent? | Safe? | Example |
|--------|---------|-------------|-------|---------|
| **GET** | Retrieve data | ✅ Yes | ✅ Yes | `GET /api/users` |
| **POST** | Create new resource | ❌ No | ❌ No | `POST /api/users` |
| **PUT** | Replace entire resource | ✅ Yes | ❌ No | `PUT /api/users/1` |
| **PATCH** | Partial update | ✅ Yes | ❌ No | `PATCH /api/users/1` |
| **DELETE** | Remove resource | ✅ Yes | ❌ No | `DELETE /api/users/1` |
| **HEAD** | Headers only, no body | ✅ Yes | ✅ Yes | `HEAD /api/users` |
| **OPTIONS** | Get supported methods | ✅ Yes | ✅ Yes | `OPTIONS /api/users` |

> **Idempotent** = calling it multiple times produces the same result
> **Safe** = does not modify data

## Key Takeaways
- HTTP is the protocol that powers the web
- Clients send requests; servers send responses
- Methods define the action; status codes show the result
- Understanding structure helps you build better APIs

---

# DAY 4 — HTTP Status Codes & Headers

## HTTP Status Codes

### 1xx — Informational
| Code | Meaning |
|------|---------|
| 100 | Continue — server received request headers |

### 2xx — Success
| Code | Meaning | When to Use |
|------|---------|-------------|
| **200** | OK | Standard success (GET, PUT, PATCH) |
| **201** | Created | Resource created successfully (POST) |
| **204** | No Content | Success but nothing to return (DELETE) |

### 3xx — Redirection
| Code | Meaning |
|------|---------|
| **301** | Moved Permanently — resource moved to new URL |
| **302** | Found — temporarily moved |
| **304** | Not Modified — use cached version |

### 4xx — Client Errors
| Code | Meaning | Cause |
|------|---------|-------|
| **400** | Bad Request | Invalid request syntax or parameters |
| **401** | Unauthorized | Authentication required or failed |
| **403** | Forbidden | Authenticated but no permission |
| **404** | Not Found | Resource doesn't exist |
| **409** | Conflict | Resource already exists |
| **422** | Unprocessable Entity | Validation failed |
| **429** | Too Many Requests | Rate limit exceeded |

### 5xx — Server Errors
| Code | Meaning |
|------|---------|
| **500** | Internal Server Error — generic server error |
| **502** | Bad Gateway — upstream server invalid response |
| **503** | Service Unavailable — server not ready (maintenance, overload) |
| **504** | Gateway Timeout — upstream took too long |

## HTTP Headers

### Request Headers (Client → Server)
| Header | Purpose |
|--------|---------|
| `Host` | Domain name of the server |
| `Authorization` | Credentials (Bearer token, Basic auth) |
| `Content-Type` | Media type of the request body |
| `Accept` | Media types the client can process |
| `Cache-Control` | Caching preferences |
| `X-Request-ID` | Unique ID for tracing requests |

### Response Headers (Server → Client)
| Header | Purpose |
|--------|---------|
| `Content-Type` | Media type of response body |
| `Content-Length` | Size of response body in bytes |
| `Cache-Control` | How the response can be cached |
| `Set-Cookie` | Instructs client to store a cookie |
| `X-RateLimit-*` | Rate limit info (limit, remaining, reset) |
| `Strict-Transport-Security` | Enforce HTTPS on client |

## Best Practices
- ✅ Always return meaningful and accurate status codes
- ✅ Include helpful error messages in the response body
- ✅ Use headers for security, caching, and performance
- ✅ Be consistent across all your APIs

---

# DAY 5 — RESTful API Design Principles

## What is REST?
**REST (Representational State Transfer)** is an architectural style for designing networked applications using standard HTTP features.

## 6 Core REST Constraints

| Constraint | Description |
|-----------|-------------|
| **Client-Server** | Separation of concerns — UI vs data/logic |
| **Stateless** | Every request contains all info needed. No session stored on server |
| **Cacheable** | Responses must define whether they can be cached |
| **Uniform Interface** | Consistent way to interact using standard methods and URLs |
| **Layered System** | Client doesn't know if it's talking to final server or proxy |
| **Code on Demand** | (Optional) Servers can send executable code to clients |

## Resource Design — URI Best Practices

```
✅ Good URIs          ❌ Bad URIs
/users               /getUsers
/users/123           /user?id=123
/users/123/orders    /getUserOrders
/products/456/reviews /getProductReviews
```

**Rules:**
- Use **nouns**, not verbs
- Use **lowercase** letters
- Use **hyphens** for readability (`/blog-posts`)
- Use **plural** nouns (`/users`, not `/user`)

## HTTP Methods for RESTful APIs

| Method | Purpose | Example | Success Response |
|--------|---------|---------|-----------------|
| GET | Retrieve collection | `GET /users` | `200 OK` |
| GET | Retrieve single | `GET /users/1` | `200 OK` |
| POST | Create new | `POST /users` | `201 Created` |
| PUT | Replace entire | `PUT /users/1` | `200 OK` |
| PATCH | Partial update | `PATCH /users/1` | `200 OK` |
| DELETE | Remove | `DELETE /users/1` | `204 No Content` |

## Request/Response Format

```json
// POST /api/users — Request Body
{
  "name": "Alice Johnson",
  "email": "alice@example.com",
  "password": "securepass123"
}

// 201 Created — Response Body
{
  "success": true,
  "data": {
    "id": "665f8c...",
    "name": "Alice Johnson",
    "email": "alice@example.com",
    "createdAt": "2024-05-01T10:00:00Z"
  }
}

// Error Response
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Email already in use",
    "statusCode": 409
  }
}
```

## API Versioning
```
/api/v1/users       ← Version in URL (most common)
/api/v2/users       ← Breaking changes go in new version
```

## Best Practices Checklist
- ✅ Use consistent naming conventions
- ✅ Return appropriate HTTP methods
- ✅ Return meaningful status codes
- ✅ Version your APIs (`/api/v1/`)
- ✅ Paginate collections
- ✅ Provide clear, consistent error messages

---

# DAY 6 — JavaScript & TypeScript Fundamentals for Backend

## JavaScript Essentials for Backend

### Variables & Scope
```javascript
// Always prefer const by default
const name = "Alice";      // cannot be reassigned
let age = 25;              // can be reassigned
// var is function-scoped — avoid it

// Destructuring
const { id, name: userName } = user;
const [first, ...rest] = users;
```

### Functions
```javascript
// Arrow function (no own `this`)
const add = (a, b) => a + b;

// Regular function (has own `this`)
function greet(name) {
  return `Hello, ${name}!`;
}

// Default parameters
const createUser = (name, role = "user") => ({ name, role });
```

### Async/Await (Essential for backend)
```javascript
// Promise-based
const getData = () => {
  return fetch('/api/users')
    .then(res => res.json())
    .catch(err => console.error(err));
};

// Async/await (cleaner)
const getData = async () => {
  try {
    const res = await fetch('/api/users');
    const data = await res.json();
    return data;
  } catch (err) {
    console.error(err);
    throw err;
  }
};

// Promise.all — run in parallel
const [users, products] = await Promise.all([
  User.find(),
  Product.find()
]);
```

### The Event Loop (Most asked interview topic)
```
Call Stack → Web APIs → Callback Queue → Microtask Queue

Execution order:
1. Synchronous code (call stack)
2. Microtasks (Promise.then, async/await)
3. Macrotasks (setTimeout, setInterval)

console.log('1');                    // 1
setTimeout(() => console.log('2')); // 4 (macrotask)
Promise.resolve().then(() =>         // 3 (microtask)
  console.log('3'));
console.log('4');                    // 2
// Output: 1, 4, 3, 2
```

### ES Modules
```javascript
// Named exports
export const add = (a, b) => a + b;
export const PI = 3.14;

// Default export
export default class UserService { }

// Imports
import UserService from './UserService.js';
import { add, PI } from './math.js';
```

### Error Handling
```javascript
// Custom error class
class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

// Usage
try {
  const user = await User.findById(id);
  if (!user) throw new AppError('User not found', 404);
} catch (err) {
  next(err); // Pass to error middleware
}
```

## TypeScript Basics

### Types & Interfaces
```typescript
// Basic types
let id: number = 1;
let name: string = "Alice";
let isActive: boolean = true;
let tags: string[] = ["dev", "node"];

// Interface
interface User {
  id: number;
  name: string;
  email: string;
  role?: string; // optional
  readonly createdAt: Date; // cannot be changed
}

// Type alias
type Role = "admin" | "user" | "guest";
type ID = string | number;
```

### Generics
```typescript
// Generic function
function getFirst<T>(arr: T[]): T | undefined {
  return arr[0];
}

// Generic interface
interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

// Usage
const response: ApiResponse<User> = {
  success: true,
  data: { id: 1, name: "Alice", email: "alice@example.com" }
};
```

### TypeScript in Express
```typescript
import { Request, Response, NextFunction } from 'express';

interface CreateUserBody {
  name: string;
  email: string;
  password: string;
}

export const createUser = async (
  req: Request<{}, {}, CreateUserBody>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { name, email, password } = req.body;
    // ...
    res.status(201).json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
};
```

### JS vs TypeScript Quick Comparison

| Feature | JavaScript | TypeScript |
|---------|-----------|-----------|
| Typing | Dynamic | Static |
| Errors found | Runtime | Compile time |
| Tooling | Basic | Excellent |
| Scalability | Harder | Easier |
| File extension | `.js` | `.ts` (compiles to `.js`) |

## Best Practices
- ✅ Use `const` by default; `let` when reassignment needed
- ✅ Keep functions small and focused (single responsibility)
- ✅ Handle errors explicitly — never silently swallow
- ✅ Use TypeScript strict mode (`"strict": true` in tsconfig)
- ✅ Write interfaces/types for all data models and API payloads
- ✅ Avoid `any` — use proper types always

---

# DAY 7 — Python Basics for Backend

## Why Python for Backend?
- Easy to read and write
- Massive ecosystem (PyPI)
- Great for APIs, automation, scripting
- Strong community
- First-class support for async

## Python Syntax Essentials

### Variables & Data Types
```python
# No type keywords — types are inferred
name = "Alice"          # str
age = 25                # int
balance = 99.99         # float
is_active = True        # bool
items = [1, 2, 3]       # list
data = {"a": 1}         # dict
nothing = None          # NoneType

# Type hints (recommended in production)
name: str = "Alice"
age: int = 25
users: list[str] = ["Alice", "Bob"]
```

### Functions
```python
def greet(name: str) -> str:
    """Return a greeting message."""
    return f"Hello, {name}!"

# Default parameters
def create_user(name: str, role: str = "user") -> dict:
    return {"name": name, "role": role}

# *args and **kwargs
def log(*args, **kwargs):
    print(args, kwargs)

# Lambda
double = lambda x: x * 2
```

### List Comprehensions & Generators
```python
# List comprehension
squares = [x**2 for x in range(10)]
adults = [u for u in users if u.age >= 18]

# Dict comprehension
user_map = {u.id: u for u in users}

# Generator (memory efficient)
def infinite_ids():
    n = 0
    while True:
        yield n
        n += 1
```

### Async Python (Essential for FastAPI)
```python
import asyncio
import aiohttp

# Async function
async def fetch_user(user_id: int) -> dict:
    async with aiohttp.ClientSession() as session:
        async with session.get(f"/api/users/{user_id}") as resp:
            return await resp.json()

# Run multiple concurrently
async def main():
    users = await asyncio.gather(
        fetch_user(1),
        fetch_user(2),
        fetch_user(3)
    )
    return users
```

### OOP in Python
```python
from dataclasses import dataclass
from datetime import datetime

@dataclass
class User:
    id: int
    name: str
    email: str
    created_at: datetime = None

    def __post_init__(self):
        if self.created_at is None:
            self.created_at = datetime.now()

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email
        }

class AdminUser(User):
    permissions: list[str]

    def can(self, action: str) -> bool:
        return action in self.permissions
```

### Error Handling
```python
# Custom exception
class AppError(Exception):
    def __init__(self, message: str, status_code: int = 500):
        self.message = message
        self.status_code = status_code
        super().__init__(message)

class NotFoundError(AppError):
    def __init__(self, resource: str, id: int):
        super().__init__(f"{resource} with id {id} not found", 404)

# Usage
try:
    user = await get_user(user_id)
    if not user:
        raise NotFoundError("User", user_id)
except NotFoundError as e:
    raise HTTPException(status_code=e.status_code, detail=e.message)
except Exception as e:
    logger.error(f"Unexpected error: {e}")
    raise HTTPException(status_code=500, detail="Internal server error")
finally:
    await db.close()
```

### Modules & Imports
```python
# Built-in modules
import math
import os
import json
from datetime import datetime
from pathlib import Path

# Third-party (install with pip)
import requests          # HTTP requests
from pydantic import BaseModel  # Data validation
import sqlalchemy        # ORM for databases

# Your own modules
from app.models import User
from app.database import get_db
from app.config import settings
```

## Best Practices
- ✅ Follow PEP 8 style guidelines
- ✅ Use meaningful names for variables and functions
- ✅ Write docstrings for functions and classes
- ✅ Use type hints throughout
- ✅ Handle errors gracefully with specific exceptions
- ✅ Use virtual environments (`python -m venv venv`)

---
# DAY 8 — Building REST APIs with Express.js

## Setting Up Express

```bash
mkdir my-api && cd my-api
npm init -y
npm install express dotenv
npm install -D nodemon typescript @types/express
```

## Project Structure (Production)
```
src/
├── config/
│   └── database.ts
├── controllers/
│   └── userController.ts
├── middleware/
│   ├── auth.ts
│   ├── errorHandler.ts
│   └── validate.ts
├── models/
│   └── User.ts
├── routes/
│   └── userRoutes.ts
├── services/
│   └── userService.ts
└── app.ts
```

## Core Express Application

```typescript
// app.ts
import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import userRoutes from './routes/userRoutes';
import { errorHandler } from './middleware/errorHandler';

const app: Application = express();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());
app.use(helmet());
app.use(morgan('dev'));

// Routes
app.use('/api/v1/users', userRoutes);

// Health check
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({ success: false, error: 'Route not found' });
});

// Global error handler (MUST be last)
app.use(errorHandler);

export default app;
```

## Routes
```typescript
// routes/userRoutes.ts
import { Router } from 'express';
import * as userController from '../controllers/userController';
import { authenticate } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { createUserSchema, updateUserSchema } from '../schemas/userSchema';

const router = Router();

router.get('/', userController.getAllUsers);
router.get('/:id', userController.getUserById);
router.post('/', validateBody(createUserSchema), userController.createUser);
router.put('/:id', authenticate, validateBody(updateUserSchema), userController.updateUser);
router.delete('/:id', authenticate, userController.deleteUser);

export default router;
```

## Controllers
```typescript
// controllers/userController.ts
import { Request, Response, NextFunction } from 'express';
import * as userService from '../services/userService';
import { AppError } from '../utils/AppError';

export const getAllUsers = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { page = 1, limit = 10, search } = req.query;
    const users = await userService.findAll({
      page: Number(page),
      limit: Number(limit),
      search: search as string
    });
    res.json({ success: true, data: users });
  } catch (err) {
    next(err);
  }
};

export const getUserById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const user = await userService.findById(req.params.id);
    if (!user) throw new AppError('User not found', 404);
    res.json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
};

export const createUser = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const user = await userService.create(req.body);
    res.status(201).json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
};
```

## Middleware

### Error Handler Middleware
```typescript
// middleware/errorHandler.ts
import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/AppError';
import logger from '../config/logger';

export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  logger.error({
    message: err.message,
    stack: err.stack,
    method: req.method,
    path: req.path,
    requestId: req.headers['x-request-id']
  });

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        message: err.message,
        code: err.code
      }
    });
    return;
  }

  // Unknown errors — don't leak details
  res.status(500).json({
    success: false,
    error: {
      message: process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err.message
    }
  });
};
```

### Request Logging Middleware
```typescript
// middleware/requestLogger.ts
import { Request, Response, NextFunction } from 'express';
import { v4 as uuid } from 'uuid';
import logger from '../config/logger';

export const requestLogger = (req: Request, res: Response, next: NextFunction) => {
  const requestId = uuid();
  const start = Date.now();

  req.headers['x-request-id'] = requestId;
  res.setHeader('X-Request-ID', requestId);

  res.on('finish', () => {
    logger.info({
      requestId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration: `${Date.now() - start}ms`
    });
  });

  next();
};
```

### Validation Middleware (Zod)
```typescript
// middleware/validate.ts
import { AnyZodObject, ZodError } from 'zod';
import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/AppError';

export const validateBody = (schema: AnyZodObject) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      req.body = await schema.parseAsync(req.body);
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        const errors = err.errors.map(e => ({
          field: e.path.join('.'),
          message: e.message
        }));
        next(new AppError(`Validation failed: ${errors[0].message}`, 422));
      } else {
        next(err);
      }
    }
  };
};
```

## Validation Schema (Zod)
```typescript
// schemas/userSchema.ts
import { z } from 'zod';

export const createUserSchema = z.object({
  name: z.string().min(2).max(100).trim(),
  email: z.string().email().toLowerCase(),
  password: z.string().min(8).max(128),
  role: z.enum(['user', 'admin']).optional().default('user')
});

export const updateUserSchema = z.object({
  name: z.string().min(2).max(100).trim().optional(),
  email: z.string().email().toLowerCase().optional()
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
```

---

# DAY 9 — Building REST APIs with FastAPI (Python)

## Setup
```bash
pip install fastapi uvicorn[standard] pydantic[email] python-dotenv
uvicorn app.main:app --reload
```

## Core Application
```python
# app/main.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from app.routers import users, auth
from app.database import init_db
from app.middleware import request_logger, error_handler

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    await init_db()
    yield
    # Shutdown
    pass

app = FastAPI(
    title="My Backend API",
    version="1.0.0",
    lifespan=lifespan
)

# Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.middleware("http")(request_logger)

# Routers
app.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
app.include_router(users.router, prefix="/api/v1/users", tags=["users"])

@app.get("/health")
async def health():
    return {"status": "ok"}
```

## Pydantic Schemas
```python
# app/schemas/user.py
from pydantic import BaseModel, EmailStr, Field, validator
from datetime import datetime
from typing import Optional
from enum import Enum

class Role(str, Enum):
    USER = "user"
    ADMIN = "admin"

class UserBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr

class UserCreate(UserBase):
    password: str = Field(..., min_length=8, max_length=128)
    role: Role = Role.USER

    @validator('password')
    def password_strength(cls, v):
        if not any(c.isdigit() for c in v):
            raise ValueError('Password must contain at least one digit')
        return v

class UserUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    email: Optional[EmailStr] = None

class UserResponse(UserBase):
    id: int
    role: Role
    created_at: datetime

    class Config:
        from_attributes = True  # Pydantic v2
```

## Router
```python
# app/routers/users.py
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from app.database import get_db
from app.schemas.user import UserCreate, UserUpdate, UserResponse
from app.services.user_service import UserService
from app.middleware.auth import get_current_user

router = APIRouter()

@router.get("/", response_model=list[UserResponse])
async def get_all_users(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    search: str | None = None,
    db: AsyncSession = Depends(get_db)
):
    service = UserService(db)
    return await service.find_all(page=page, limit=limit, search=search)

@router.get("/{user_id}", response_model=UserResponse)
async def get_user(user_id: int, db: AsyncSession = Depends(get_db)):
    service = UserService(db)
    user = await service.find_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user

@router.post("/", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def create_user(body: UserCreate, db: AsyncSession = Depends(get_db)):
    service = UserService(db)
    return await service.create(body)

@router.put("/{user_id}", response_model=UserResponse)
async def update_user(
    user_id: int,
    body: UserUpdate,
    db: AsyncSession = Depends(get_db),
    current_user = Depends(get_current_user)
):
    service = UserService(db)
    return await service.update(user_id, body)

@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(user_id: int, db: AsyncSession = Depends(get_db)):
    service = UserService(db)
    await service.delete(user_id)
```

## Dependency Injection
```python
# app/dependencies.py
from fastapi import Depends, HTTPException
from app.database import get_db
from app.services.user_service import UserService

# Reusable dependency
async def get_user_service(db = Depends(get_db)) -> UserService:
    return UserService(db)

# Pagination dependency
from pydantic import BaseModel

class PaginationParams(BaseModel):
    page: int = 1
    limit: int = 10

async def pagination(page: int = 1, limit: int = 10) -> PaginationParams:
    return PaginationParams(page=page, limit=limit)
```

## FastAPI vs Express Comparison

| Feature | FastAPI (Python) | Express (Node.js) |
|---------|-----------------|-------------------|
| Async | Native asyncio | Native event loop |
| Validation | Pydantic (built-in) | Zod/Joi (manual) |
| API Docs | Auto-generated Swagger | Manual (swagger-jsdoc) |
| Performance | Very high (Starlette) | Very high (libuv) |
| Type Safety | Python type hints | TypeScript |
| Learning Curve | Low-Medium | Low |

---

# DAY 10 — Databases: SQL vs NoSQL

## What is a Database?
A database is an organized collection of data that can be easily stored, accessed, managed, and updated. Databases help applications **persist data** beyond the application's runtime.

## Why Databases?
- Store and organize data efficiently
- Ensure data integrity and consistency
- Enable fast retrieval and querying
- Support analytics and decision making
- Power dynamic applications at scale

## SQL vs NoSQL — At a Glance

| Feature | SQL (Relational) | NoSQL (Non-Relational) |
|---------|-----------------|----------------------|
| **Data Structure** | Tables (Rows & Columns) | Documents, Key-Value, Wide Columns, Graphs |
| **Schema** | Fixed schema | Flexible / Schema-less |
| **Query Language** | SQL | Varies (JSON queries, APIs) |
| **Relationships** | Strong (JOINs) | Limited or embedded |
| **Transactions** | ACID compliant | BASE (Eventually consistent) |
| **Scalability** | Vertical (scale up) | Horizontal (scale out) |
| **Best For** | Complex queries, structured data | Big data, high availability, rapid development |
| **Examples** | PostgreSQL, MySQL, SQLite | MongoDB, Redis, DynamoDB, Cassandra |

## When to Use SQL
- Structured data with clear relationships
- Complex queries and transactions required
- Data consistency is critical (banking, billing, e-commerce)
- Examples: ERP, CRM, financial systems

## When to Use NoSQL
- Need to scale horizontally and handle large volumes
- Data is unstructured or constantly changing
- High availability and performance are the priority
- Examples: Social feeds, real-time analytics, IoT apps

## Key Takeaway
> There's no one-size-fits-all. Choose the right database based on your application's needs, scale, and data model. As a backend engineer, **know both**.

---

# DAY 11 — PostgreSQL: Setup & Querying

## Why PostgreSQL?
- Open source & reliable
- ACID compliant
- Powerful performance
- Extensible (PostGIS, pgvector, etc.)
- A mature, widely used open-source relational database with a broad feature set

## Setup
```bash
# macOS
brew install postgresql
brew services start postgresql
psql -U postgres

# Linux
sudo apt install postgresql
sudo systemctl start postgresql
sudo -u postgres psql

# Create database
CREATE DATABASE myapp;
\c myapp  -- connect to database
```

## Creating Tables
```sql
-- Users table
CREATE TABLE users (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    email       VARCHAR(100) UNIQUE NOT NULL,
    age         INT CHECK (age >= 0),
    role        VARCHAR(20) DEFAULT 'user',
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Posts table
CREATE TABLE posts (
    id          SERIAL PRIMARY KEY,
    user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title       VARCHAR(255) NOT NULL,
    body        TEXT,
    published   BOOLEAN DEFAULT false,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Index for frequently queried column
CREATE INDEX idx_posts_user_id ON posts(user_id);
CREATE INDEX idx_users_email ON users(email);
```

## CRUD Operations
```sql
-- CREATE
INSERT INTO users (name, email, age)
VALUES ('Alice', 'alice@example.com', 25);

-- Read multiple rows
INSERT INTO users (name, email, age) VALUES
('Bob', 'bob@example.com', 30),
('Charlie', 'charlie@example.com', 22);

-- READ
SELECT * FROM users;
SELECT id, name, email FROM users WHERE age > 20;
SELECT * FROM users ORDER BY created_at DESC LIMIT 10 OFFSET 0;

-- UPDATE
UPDATE users SET age = 26 WHERE id = 1;
UPDATE users SET role = 'admin' WHERE email = 'alice@example.com';
-- For targeted updates, verify the WHERE predicate first; broad updates require explicit intent

-- DELETE
DELETE FROM users WHERE id = 3;
-- For targeted deletes, verify the WHERE predicate first; full-table removal is a separate operation
TRUNCATE TABLE users RESTART IDENTITY; -- reset auto-increment
```

## Advanced Queries
```sql
-- JOINs
SELECT u.name, p.title, p.created_at
FROM posts p
JOIN users u ON p.user_id = u.id
WHERE p.published = true
ORDER BY p.created_at DESC;

-- LEFT JOIN (include users with no posts)
SELECT u.name, COUNT(p.id) AS post_count
FROM users u
LEFT JOIN posts p ON u.id = p.user_id
GROUP BY u.id, u.name
ORDER BY post_count DESC;

-- CTE (Common Table Expression)
WITH active_users AS (
    SELECT id, name, email
    FROM users
    WHERE role != 'banned'
),
user_post_counts AS (
    SELECT user_id, COUNT(*) AS post_count
    FROM posts
    GROUP BY user_id
)
SELECT au.name, COALESCE(upc.post_count, 0) AS posts
FROM active_users au
LEFT JOIN user_post_counts upc ON au.id = upc.user_id;

-- Window Functions
SELECT
    name,
    age,
    AVG(age) OVER () AS avg_age,
    RANK() OVER (ORDER BY age DESC) AS age_rank,
    ROW_NUMBER() OVER (PARTITION BY role ORDER BY created_at) AS rn
FROM users;

-- Subquery
SELECT * FROM users
WHERE id IN (
    SELECT DISTINCT user_id FROM posts WHERE published = true
);
```

## Useful psql Commands
```
\l          — List all databases
\c dbname   — Connect to database
\dt         — List all tables
\d table    — Describe a table
\dn         — List all schemas
\q          — Quit psql
\h SELECT   — Help for SELECT command
```

## Best Practices
- ✅ Always name tables in plural (`users`, not `user`)
- ✅ Use `snake_case` for table and column names
- ✅ Add indexes on frequently searched columns
- ✅ Use constraints (NOT NULL, UNIQUE, CHECK) for data integrity
- ✅ Use parameterized queries to prevent SQL injection
- ✅ Back up regularly with `pg_dump`

---

# DAY 12 — Schema Design & Normalization

## What is a Database Schema?
A schema is the **blueprint** of your database. It defines tables, columns, data types, relationships, constraints, and rules for storing and organizing data.

## The Problem: Unnormalized Table
```sql
-- BAD DESIGN ❌ — Everything in one table
-- order_id | order_date | customer_id | customer_name | customer_email | product_id | product_name | product_price | quantity
-- 1001 | 2024-05-01 | 1 | Alice | alice@ex.com | 10 | Laptop | 800 | 1
-- 1001 | 2024-05-01 | 1 | Alice | alice@ex.com | 12 | Mouse | 25 | 2
-- Problems: data redundancy, update anomalies, insertion anomalies
```

## Normalization Forms

### 1NF — First Normal Form
- Each column has atomic (indivisible) values
- No repeating groups or arrays
- Unique rows
- **Goal**: Eliminate repeating groups

### 2NF — Second Normal Form
- Already in 1NF
- All non-key attributes fully depend on the whole primary key
- No partial dependency
- **Goal**: Remove partial dependencies

### 3NF — Third Normal Form
- Already in 2NF
- No transitive dependency (non-key column depends on another non-key column)
- **Goal**: Remove transitive dependencies

### BCNF — Boyce-Codd Normal Form
- Stronger version of 3NF
- Every determinant is a candidate key

## Normalized E-commerce Schema (Good Design ✅)
```sql
CREATE TABLE customers (
    customer_id  SERIAL PRIMARY KEY,
    name         VARCHAR(100) NOT NULL,
    email        VARCHAR(100) UNIQUE NOT NULL,
    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE categories (
    category_id  SERIAL PRIMARY KEY,
    name         VARCHAR(100) NOT NULL
);

CREATE TABLE products (
    product_id   SERIAL PRIMARY KEY,
    name         VARCHAR(255) NOT NULL,
    price        DECIMAL(10,2) NOT NULL CHECK (price > 0),
    category_id  INT REFERENCES categories(category_id),
    stock        INT DEFAULT 0
);

CREATE TABLE orders (
    order_id     SERIAL PRIMARY KEY,
    customer_id  INT NOT NULL REFERENCES customers(customer_id),
    order_date   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    status       VARCHAR(20) DEFAULT 'pending',
    total_amount DECIMAL(10,2)
);

CREATE TABLE order_items (
    order_item_id SERIAL PRIMARY KEY,
    order_id     INT NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
    product_id   INT NOT NULL REFERENCES products(product_id),
    quantity     INT NOT NULL CHECK (quantity > 0),
    unit_price   DECIMAL(10,2) NOT NULL  -- snapshot at time of order
);
```

## Key Types
| Key Type | Description |
|----------|-------------|
| **Primary Key** | Uniquely identifies each row. Cannot be NULL |
| **Foreign Key** | References primary key of another table |
| **Unique Key** | All values must be unique (can be NULL) |
| **Composite Key** | Primary key made of multiple columns |
| **Candidate Key** | Minimal super key (no extra attributes) |

## Relationships
```
One-to-One:    User ──── UserProfile
One-to-Many:   User ────< Orders (one user, many orders)
Many-to-Many:  Orders >────< Products (via order_items)
```

## Best Practices
- ✅ Identify entities and their relationships first (ERD)
- ✅ Choose appropriate data types
- ✅ Define primary and foreign keys
- ✅ Add constraints (NOT NULL, UNIQUE, CHECK)
- ✅ Index frequently queried columns
- ✅ Avoid redundancy — follow normalization

---

# DAY 13 — MongoDB: Documents & Collections

## What is MongoDB?
MongoDB is a **NoSQL database** that stores data in BSON (Binary JSON) documents inside collections. Each document can have different fields — schema is flexible.

## Key Concepts

| SQL | MongoDB | Description |
|-----|---------|-------------|
| Database | Database | Container for collections |
| Table | Collection | Group of documents |
| Row | Document | A single record (JSON-like) |
| Column | Field | A key-value pair in a document |
| JOIN | $lookup / embed | Combining related data |

## Document Example (BSON)
```json
{
  "_id": ObjectId("664b7f9fb7d3c1a2b8f8a1e1"),
  "name": "Alice",
  "email": "alice@example.com",
  "age": 25,
  "skills": ["Node.js", "MongoDB"],
  "address": {
    "city": "New York",
    "country": "USA"
  },
  "isActive": true,
  "createdAt": ISODate("2024-05-01T10:00:00Z")
}
```

## CRUD Operations (MongoDB Shell)
```javascript
// CREATE
db.users.insertOne({
  name: "Charlie", age: 28, email: "charlie@example.com"
});

db.users.insertMany([
  { name: "Dave", age: 32 },
  { name: "Eve", age: 24 }
]);

// READ
db.users.find();                           // All documents
db.users.find({ age: { $gt: 20 } });      // Filter
db.users.find({ name: "Alice" }, { name: 1, email: 1 }); // Projection
db.users.findOne({ email: "alice@example.com" });
db.users.find().sort({ createdAt: -1 }).limit(10);

// UPDATE
db.users.updateOne(
  { name: "Alice" },
  { $set: { age: 26 } }
);
db.users.updateMany(
  { isActive: false },
  { $set: { isActive: true } }
);

// DELETE
db.users.deleteOne({ name: "Bob" });
db.users.deleteMany({ isActive: false });
```

## Query Operators
```javascript
// Comparison
{ age: { $eq: 25 } }     // equal
{ age: { $ne: 25 } }     // not equal
{ age: { $gt: 20 } }     // greater than
{ age: { $gte: 20 } }    // greater than or equal
{ age: { $lt: 30 } }     // less than
{ age: { $in: [25, 30] } } // in array

// Logical
{ $and: [{ age: { $gt: 18 } }, { isActive: true }] }
{ $or: [{ age: { $lt: 18 } }, { role: "admin" }] }
{ $not: { age: { $gt: 30 } } }

// Array
{ skills: { $in: ["Node.js"] } }       // contains
{ skills: { $all: ["Node.js", "React"] } } // contains all
{ skills: { $size: 3 } }               // array length
```

## Embedding vs Referencing
```javascript
// EMBEDDING (denormalized) — good for data accessed together
{
  "_id": ObjectId("..."),
  "name": "Alice",
  "address": {              // embedded document
    "city": "NYC",
    "zip": "10001"
  },
  "reviews": [              // embedded array
    { "rating": 5, "text": "Great!" }
  ]
}

// REFERENCING (normalized) — good for large/shared data
{
  "_id": ObjectId("..."),
  "name": "Alice",
  "orderId": ObjectId("...") // reference to orders collection
}
```

## Aggregation Pipeline
```javascript
db.orders.aggregate([
  // Stage 1: Filter
  { $match: { status: "completed" } },

  // Stage 2: Join with products
  { $lookup: {
    from: "products",
    localField: "productId",
    foreignField: "_id",
    as: "product"
  }},

  // Stage 3: Unwind array
  { $unwind: "$product" },

  // Stage 4: Group and sum
  { $group: {
    _id: "$product.category",
    totalRevenue: { $sum: { $multiply: ["$quantity", "$product.price"] } },
    orderCount: { $sum: 1 }
  }},

  // Stage 5: Sort
  { $sort: { totalRevenue: -1 } }
]);
```

## When to Use MongoDB
- ✅ When data is semi-structured or evolving
- ✅ When you need high scalability
- ✅ When speed and flexibility are important
- ✅ When relationships are complex or vary
- ❌ When data consistency and complex JOINs are critical
- ❌ When you need multi-document ACID transactions heavily

---
# DAY 14 — Mongoose: MongoDB ODM for Node.js

## What is Mongoose?
Mongoose is an **ODM (Object Data Modeling)** library for MongoDB and Node.js. It provides schema-based modeling, validation, and middleware.

## Setup
```bash
npm install mongoose dotenv
```

```typescript
// config/database.ts
import mongoose from 'mongoose';

const connectDB = async (): Promise<void> => {
  try {
    await mongoose.connect(process.env.MONGO_URI!);
    console.log('✅ MongoDB connected');
  } catch (err) {
    console.error('❌ MongoDB connection error:', err);
    process.exit(1);
  }
};

mongoose.connection.on('disconnected', () => {
  console.log('MongoDB disconnected');
});

export default connectDB;
```

## Schema & Model
```typescript
// models/User.ts
import mongoose, { Document, Schema, Model } from 'mongoose';
import bcrypt from 'bcryptjs';

export interface IUser extends Document {
  name: string;
  email: string;
  password: string;
  age?: number;
  role: 'user' | 'admin';
  isActive: boolean;
  createdAt: Date;
  comparePassword(candidate: string): Promise<boolean>;
}

const userSchema = new Schema<IUser>({
  name:     { type: String, required: true, trim: true },
  email:    { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true, minlength: 6, select: false },
  age:      { type: Number, min: 0 },
  role:     { type: String, enum: ['user', 'admin'], default: 'user' },
  isActive: { type: Boolean, default: true },
}, {
  timestamps: true,  // adds createdAt and updatedAt
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
userSchema.index({ email: 1 });
userSchema.index({ createdAt: -1 });

// Virtual
userSchema.virtual('displayName').get(function() {
  return `${this.name} (${this.role})`;
});

// Pre-save middleware (hash password)
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Instance method
userSchema.methods.comparePassword = async function(candidate: string) {
  return bcrypt.compare(candidate, this.password);
};

// Static method
userSchema.statics.findByEmail = function(email: string) {
  return this.findOne({ email: email.toLowerCase() });
};

const User: Model<IUser> = mongoose.model<IUser>('User', userSchema);
export default User;
```

## CRUD with Mongoose
```typescript
// services/userService.ts
import User, { IUser } from '../models/User';

// CREATE
const createUser = async (data: Partial<IUser>): Promise<IUser> => {
  const user = await User.create(data);
  return user;
};

// READ ALL (with pagination)
const getAllUsers = async (page = 1, limit = 10) => {
  const skip = (page - 1) * limit;
  const [users, total] = await Promise.all([
    User.find({ isActive: true })
        .select('-password')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
    User.countDocuments({ isActive: true })
  ]);
  return {
    data: users,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  };
};

// READ ONE
const getUserById = async (id: string): Promise<IUser | null> => {
  return User.findById(id).select('-password');
};

// UPDATE
const updateUser = async (
  id: string,
  updates: Partial<IUser>
): Promise<IUser | null> => {
  return User.findByIdAndUpdate(
    id,
    { $set: updates },
    { new: true, runValidators: true }
  ).select('-password');
};

// DELETE
const deleteUser = async (id: string): Promise<void> => {
  await User.findByIdAndDelete(id);
};

// SOFT DELETE
const softDeleteUser = async (id: string): Promise<void> => {
  await User.findByIdAndUpdate(id, { isActive: false });
};
```

## Best Practices
- ✅ Always validate input data
- ✅ Handle errors with try-catch
- ✅ Use async/await for cleaner code
- ✅ Use `runValidators: true` on updates
- ✅ Use `.select()` to limit returned fields
- ✅ Paginate results for large datasets
- ✅ Add indexes for frequently queried fields

---

# DAY 15 — SQLAlchemy: PostgreSQL ORM for Python

## Setup
```bash
pip install sqlalchemy asyncpg alembic pydantic[email]
```

## Database Configuration
```python
# app/database.py
from sqlalchemy.ext.asyncio import (
    AsyncSession, create_async_engine, async_sessionmaker
)
from sqlalchemy.orm import DeclarativeBase
from app.config import settings

engine = create_async_engine(
    settings.DATABASE_URL,
    echo=True,  # Log SQL (disable in production)
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=20
)

AsyncSessionLocal = async_sessionmaker(
    engine, class_=AsyncSession, expire_on_commit=False
)

class Base(DeclarativeBase):
    pass

async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()

async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
```

## Models
```python
# app/models/user.py
from sqlalchemy import Column, Integer, String, Boolean, DateTime, Enum
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database import Base
import enum

class Role(enum.Enum):
    USER = "user"
    ADMIN = "admin"

class User(Base):
    __tablename__ = "users"

    id         = Column(Integer, primary_key=True, index=True)
    name       = Column(String(100), nullable=False)
    email      = Column(String(100), unique=True, nullable=False, index=True)
    password   = Column(String(255), nullable=False)
    role       = Column(Enum(Role), default=Role.USER)
    is_active  = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationship
    posts = relationship("Post", back_populates="author", lazy="selectin")

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "role": self.role.value,
        }
```

## Service Layer
```python
# app/services/user_service.py
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, update, delete
from app.models.user import User
from app.schemas.user import UserCreate, UserUpdate
from app.utils.password import hash_password

class UserService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def find_all(self, page: int = 1, limit: int = 10):
        offset = (page - 1) * limit
        stmt = (
            select(User)
            .where(User.is_active == True)
            .order_by(User.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
        result = await self.db.execute(stmt)
        users = result.scalars().all()

        count_stmt = select(func.count()).where(User.is_active == True)
        total = await self.db.scalar(count_stmt)

        return {"data": users, "total": total, "page": page, "limit": limit}

    async def find_by_id(self, user_id: int) -> User | None:
        return await self.db.get(User, user_id)

    async def find_by_email(self, email: str) -> User | None:
        stmt = select(User).where(User.email == email.lower())
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def create(self, data: UserCreate) -> User:
        existing = await self.find_by_email(data.email)
        if existing:
            raise ValueError("Email already in use")

        user = User(
            name=data.name,
            email=data.email.lower(),
            password=hash_password(data.password),
            role=data.role
        )
        self.db.add(user)
        await self.db.flush()
        await self.db.refresh(user)
        return user

    async def update(self, user_id: int, data: UserUpdate) -> User | None:
        user = await self.find_by_id(user_id)
        if not user:
            return None
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(user, field, value)
        await self.db.flush()
        await self.db.refresh(user)
        return user

    async def delete(self, user_id: int) -> bool:
        user = await self.find_by_id(user_id)
        if not user:
            return False
        await self.db.delete(user)
        return True
```

## Alembic Migrations
```bash
# Initialize
alembic init alembic

# Create migration
alembic revision --autogenerate -m "create users table"

# Apply migration
alembic upgrade head

# Rollback
alembic downgrade -1
```

---

# DAY 16 — Authentication: Sessions, Cookies & JWT

## Authentication vs Authorization

| Concept | Question | Example |
|---------|---------|---------|
| **Authentication** | Who are you? | Login with email/password |
| **Authorization** | What can you do? | Only admins can delete users |

## Sessions & Cookies

### How They Work Together
```
1. User logs in → Server validates credentials
2. Server creates session → Stores in session store (Redis/DB)
3. Server sends session ID in Set-Cookie header
4. Browser stores cookie → Sends it with every request
5. Server reads session ID → Loads user from session store
```

### Session Setup (Express)
```typescript
import session from 'express-session';
import RedisStore from 'connect-redis';
import { createClient } from 'redis';

const redisClient = createClient({ url: process.env.REDIS_URL });
await redisClient.connect();

app.use(session({
  store: new RedisStore({ client: redisClient }),
  secret: process.env.SESSION_SECRET!,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,      // JavaScript cannot access
    secure: true,        // HTTPS only
    sameSite: 'lax',     // CSRF protection
    maxAge: 86400000     // 1 day
  }
}));

// Login route
app.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email });
  if (!user || !await user.comparePassword(password)) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }
  req.session.user = { id: user.id, name: user.name, role: user.role };
  res.json({ message: 'Login successful' });
});

// Logout
app.post('/logout', (req, res) => {
  req.session.destroy(err => {
    res.clearCookie('connect.sid');
    res.json({ message: 'Logged out' });
  });
});
```

### Cookies vs Sessions

| Feature | Cookies | Sessions |
|---------|---------|---------|
| Where stored | Client (Browser) | Server |
| What stored | Small amount (string) | User data on server |
| Security | Less secure (can be modified) | More secure |
| Size Limit | ~4KB per cookie | No practical limit |
| Use Cases | Preferences, tokens, tracking | Login state, user cart |

## JWT — JSON Web Tokens

### What is JWT?
A compact, URL-safe token used to transfer claims between two parties. It is **digitally signed** and can be **verified** without a database lookup.

### JWT Structure
```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.    ← Header (base64url)
eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6Ikpv  ← Payload (base64url)
hn0K.                                       ← Signature
```

```json
// Header
{ "alg": "HS256", "typ": "JWT" }

// Payload (Claims)
{
  "sub": "user_id_123",
  "email": "alice@example.com",
  "role": "user",
  "iat": 1718156600,    // issued at
  "exp": 1718160200     // expires at
}
```

### JWT Implementation (Node.js)
```typescript
// utils/jwt.ts
import jwt from 'jsonwebtoken';
import { AppError } from './AppError';

interface TokenPayload {
  sub: string;
  email: string;
  role: string;
}

export const signAccessToken = (payload: TokenPayload): string => {
  return jwt.sign(payload, process.env.JWT_ACCESS_SECRET!, {
    expiresIn: '15m',
    issuer: 'myapp'
  });
};

export const signRefreshToken = (payload: TokenPayload): string => {
  return jwt.sign(payload, process.env.JWT_REFRESH_SECRET!, {
    expiresIn: '7d'
  });
};

export const verifyAccessToken = (token: string): TokenPayload => {
  try {
    return jwt.verify(token, process.env.JWT_ACCESS_SECRET!) as TokenPayload;
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new AppError('Token expired', 401);
    }
    throw new AppError('Invalid token', 401);
  }
};
```

### JWT Middleware
```typescript
// middleware/auth.ts
import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/jwt';
import { AppError } from '../utils/AppError';

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; email: string; role: string };
    }
  }
}

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return next(new AppError('No token provided', 401));
  }

  try {
    const token = authHeader.split(' ')[1];
    const decoded = verifyAccessToken(token);
    req.user = { id: decoded.sub, email: decoded.email, role: decoded.role };
    next();
  } catch (err) {
    next(err);
  }
};

export const authorize = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError('Insufficient permissions', 403));
    }
    next();
  };
};
```

### Access + Refresh Token Pattern
```typescript
// controllers/authController.ts
import { createClient } from 'redis';

const redis = createClient({ url: process.env.REDIS_URL });

export const login = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body;
    const user = await User.findByEmail(email);
    if (!user || !await user.comparePassword(password)) {
      throw new AppError('Invalid credentials', 401);
    }

    const payload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);

    // Store refresh token in Redis
    await redis.setEx(`refresh:${user.id}`, 7 * 24 * 60 * 60, refreshToken);

    res.json({
      accessToken,
      refreshToken,
      user: { id: user.id, name: user.name, email: user.email }
    });
  } catch (err) {
    next(err);
  }
};

export const refresh = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { refreshToken } = req.body;
    const decoded = verifyRefreshToken(refreshToken);

    // Check if token is in Redis (not revoked)
    const stored = await redis.get(`refresh:${decoded.sub}`);
    if (stored !== refreshToken) {
      throw new AppError('Invalid refresh token', 401);
    }

    const payload = { sub: decoded.sub, email: decoded.email, role: decoded.role };
    const newAccessToken = signAccessToken(payload);
    const newRefreshToken = signRefreshToken(payload);

    // Rotate refresh token
    await redis.setEx(`refresh:${decoded.sub}`, 7 * 24 * 60 * 60, newRefreshToken);

    res.json({ accessToken: newAccessToken, refreshToken: newRefreshToken });
  } catch (err) {
    next(err);
  }
};

export const logout = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await redis.del(`refresh:${req.user!.id}`);
    res.json({ message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
};
```

### Access Token vs Refresh Token

| | Access Token | Refresh Token |
|--|-------------|--------------|
| **Purpose** | Access protected resources | Get a new access token |
| **Lifetime** | Short (15m – 1h) | Long (7d – 30d) |
| **Stored** | Memory / HttpOnly cookie | HttpOnly cookie (secure) |
| **Risk** | Short-lived, less risk | More powerful, protect well |

## Best Practices
- ✅ Use strong JWT secrets (32+ random bytes)
- ✅ Set short expiration times for access tokens
- ✅ Store refresh tokens in HttpOnly cookies or Redis
- ✅ Implement refresh token rotation
- ✅ Always use HTTPS in production
- ✅ Never store sensitive data in JWT payload
- ✅ Implement token revocation via Redis blacklist

---

# DAY 17 — Registration, Login & RBAC

## User Registration Endpoint

### Flow
```
1. Client sends name, email, password
2. Server validates input (Zod/Pydantic)
3. Check if email already exists
4. Hash password with bcrypt
5. Save user to database
6. Return success (no token on register — security best practice)
```

### Implementation
```typescript
// POST /api/auth/register
export const register = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, email, password } = req.body; // Already validated by Zod

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) throw new AppError('Email already in use', 409);

    const user = await User.create({ name, email, password }); // bcrypt in pre-save hook

    res.status(201).json({
      success: true,
      message: 'Registration successful',
      data: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  } catch (err) {
    next(err);
  }
};
```

## Password Hashing
```typescript
// utils/password.ts
import bcrypt from 'bcryptjs';
import argon2 from 'argon2'; // More secure than bcrypt

// bcrypt (industry standard)
export const hashPassword = async (plain: string): Promise<string> => {
  const salt = await bcrypt.genSalt(12); // cost factor
  return bcrypt.hash(plain, salt);
};

export const comparePassword = async (
  plain: string,
  hashed: string
): Promise<boolean> => {
  return bcrypt.compare(plain, hashed);
};

// Argon2 (recommended for new projects)
export const hashPasswordArgon = async (plain: string): Promise<string> => {
  return argon2.hash(plain, {
    type: argon2.argon2id,
    memoryCost: 65536, // 64MB
    timeCost: 3,
    parallelism: 4
  });
};
```

## Role-Based Access Control (RBAC)

### Role Design
```typescript
// types/roles.ts
export enum Role {
  USER = 'user',
  MODERATOR = 'moderator',
  ADMIN = 'admin'
}

export const PERMISSIONS = {
  [Role.USER]: ['read:own_profile', 'update:own_profile', 'create:post'],
  [Role.MODERATOR]: ['read:all_users', 'delete:post', 'ban:user'],
  [Role.ADMIN]: ['*'] // all permissions
} as const;

export const hasPermission = (role: Role, permission: string): boolean => {
  const permissions = PERMISSIONS[role];
  return permissions.includes('*') || permissions.includes(permission as any);
};
```

### RBAC Middleware
```typescript
// Middleware: authorize by role
export const requireRole = (...roles: Role[]) =>
  (req: Request, res: Response, next: NextFunction) => {
    if (!roles.includes(req.user!.role as Role)) {
      return next(new AppError('Access denied', 403));
    }
    next();
  };

// Middleware: authorize by permission
export const requirePermission = (permission: string) =>
  (req: Request, res: Response, next: NextFunction) => {
    if (!hasPermission(req.user!.role as Role, permission)) {
      return next(new AppError('Insufficient permissions', 403));
    }
    next();
  };

// Route protection
router.delete('/users/:id',
  authenticate,
  requireRole(Role.ADMIN),
  deleteUser
);

router.patch('/posts/:id',
  authenticate,
  requirePermission('delete:post'),
  deletePost
);
```

## Rate Limiting (Login Protection)
```typescript
import rateLimit from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';

// General rate limiter
export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,                  // requests per window
  message: { error: 'Too many requests, please try again later' }
});

// Strict rate limiter for auth routes
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: true,
  message: { error: 'Too many login attempts, please try again in 15 minutes' },
  store: new RedisStore({ client: redis }) // distributed rate limiting
});

// Apply
app.use('/api/v1/auth/login', authLimiter);
app.use('/api/', generalLimiter);
```

---

# DAY 18 — Error Handling & Logging

## Types of Errors

| Type | Description | Example |
|------|-------------|---------|
| **Operational** | Expected errors | Invalid input, user not found |
| **Programmer** | Bugs in code | TypeError, null reference |
| **System** | External failures | Database down, network timeout |
| **Custom** | Application-specific | Insufficient balance, quota exceeded |

## Custom Error Class
```typescript
// utils/AppError.ts
export class AppError extends Error {
  constructor(
    public message: string,
    public statusCode: number = 500,
    public code?: string,
    public isOperational: boolean = true
  ) {
    super(message);
    this.name = 'AppError';
    Error.captureStackTrace(this, this.constructor);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string) {
    super(`${resource} not found`, 404, 'NOT_FOUND');
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, 422, 'VALIDATION_ERROR');
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(message, 403, 'FORBIDDEN');
  }
}
```

## Global Error Handler
```typescript
// middleware/errorHandler.ts
import { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/AppError';
import logger from '../config/logger';

export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const requestId = req.headers['x-request-id'] as string;

  // Log the error
  logger.error({
    requestId,
    name: err.name,
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
    userId: req.user?.id
  });

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    res.status(422).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: err.message, requestId }
    });
    return;
  }

  // Mongoose duplicate key
  if ((err as any).code === 11000) {
    const field = Object.keys((err as any).keyValue)[0];
    res.status(409).json({
      success: false,
      error: { code: 'DUPLICATE_KEY', message: `${field} already exists`, requestId }
    });
    return;
  }

  // Operational errors (our AppError)
  if (err instanceof AppError && err.isOperational) {
    res.status(err.statusCode).json({
      success: false,
      error: { code: err.code, message: err.message, requestId }
    });
    return;
  }

  // Unknown errors — don't leak details in production
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err.message,
      requestId
    }
  });
};
```

## Structured Logging

### Node.js — Pino Logger
```typescript
// config/logger.ts
import pino from 'pino';

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  transport: process.env.NODE_ENV !== 'production' ? {
    target: 'pino-pretty',
    options: { colorize: true, translateTime: 'SYS:standard' }
  } : undefined,
  base: {
    env: process.env.NODE_ENV,
    service: 'my-backend-api'
  },
  redact: ['req.headers.authorization', 'body.password'] // Don't log sensitive data
});

export default logger;

// Usage
logger.info({ userId: '123', action: 'login' }, 'User logged in');
logger.error({ err, requestId }, 'Database query failed');
logger.warn({ ip, attempts: 5 }, 'Multiple failed login attempts');
```

### Python — Loguru
```python
# config/logger.py
from loguru import logger
import sys

logger.remove()  # Remove default handler

# Console handler (development)
logger.add(
    sys.stdout,
    format="{time:YYYY-MM-DD HH:mm:ss} | {level} | {name}:{line} | {message}",
    level="DEBUG",
    colorize=True
)

# File handler (production)
logger.add(
    "logs/app.log",
    format="{time} | {level} | {name} | {message} | {extra}",
    level="INFO",
    rotation="10 MB",
    retention="30 days",
    compression="zip",
    serialize=True  # JSON format
)

# Usage
logger.info("Server started on port {port}", port=8000)
logger.bind(user_id="123", request_id="abc").info("User logged in")
logger.error("Database connection failed: {error}", error=str(e))
```

## Log Levels
```
TRACE   → Most detailed, almost never used in production
DEBUG   → Detailed debugging info
INFO    → General operational messages (user logged in, server started)
WARN    → Potentially harmful situations (deprecated API, slow query)
ERROR   → Error events — operation failed but app continues
FATAL   → Very severe errors — app may abort
```

## What to Log
```typescript
// ✅ Log these
logger.info({ requestId, method, path, statusCode, duration }, 'Request completed');
logger.error({ err, requestId, userId }, 'Failed to process payment');
logger.warn({ ip, count: 50 }, 'Suspicious request rate from IP');
logger.info({ userId, action: 'password_changed' }, 'Security event');

// ❌ Never log these
// Passwords, credit card numbers, SSNs, tokens, full request bodies with PII
```

## Best Practices Checklist
- ✅ Always validate input and handle expected errors
- ✅ Use `try-catch` in async functions; pass errors to `next(err)`
- ✅ Use a centralized error handler (last middleware)
- ✅ Don't expose stack traces or internal details in production
- ✅ Log errors with enough context (requestId, userId, path)
- ✅ Use log levels appropriately — don't log everything at ERROR
- ✅ Use structured logging for application events; avoid ad-hoc logs and redact sensitive fields
- ✅ Don't ignore errors — always handle or re-throw

---

# DAY 19 — Testing Backend Applications

## The Testing Pyramid

```
           /\
          /e2e\          ← Few (Playwright, Cypress)
         /------\
        /integr. \       ← Some (Supertest, httpx)
       /------------\
      /   unit tests  \  ← Many (Jest, pytest)
     /------------------\
```

## Unit Testing — Node.js (Jest)

```typescript
// services/__tests__/userService.test.ts
import { UserService } from '../userService';
import { User } from '../../models/User';

// Mock the model
jest.mock('../../models/User');
const MockUser = User as jest.Mocked<typeof User>;

describe('UserService', () => {
  let service: UserService;

  beforeEach(() => {
    service = new UserService();
    jest.clearAllMocks();
  });

  describe('findById', () => {
    it('should return user when found', async () => {
      const mockUser = { id: '1', name: 'Alice', email: 'alice@example.com' };
      MockUser.findById.mockResolvedValue(mockUser as any);

      const result = await service.findById('1');

      expect(result).toEqual(mockUser);
      expect(MockUser.findById).toHaveBeenCalledWith('1');
    });

    it('should return null when user not found', async () => {
      MockUser.findById.mockResolvedValue(null);

      const result = await service.findById('999');

      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('should throw error if email already exists', async () => {
      MockUser.findOne.mockResolvedValue({ email: 'alice@example.com' } as any);

      await expect(
        service.create({ name: 'Alice', email: 'alice@example.com', password: 'pass123' })
      ).rejects.toThrow('Email already in use');
    });
  });
});
```

## Integration Testing — API Endpoints (Supertest)

```typescript
// __tests__/users.test.ts
import request from 'supertest';
import app from '../app';
import { connectDB, disconnectDB } from '../config/database';
import User from '../models/User';

describe('User API', () => {
  let authToken: string;
  let userId: string;

  beforeAll(async () => {
    await connectDB();
  });

  afterAll(async () => {
    await User.deleteMany({});
    await disconnectDB();
  });

  afterEach(async () => {
    await User.deleteMany({ email: /test/ });
  });

  describe('POST /api/v1/users', () => {
    it('should create user and return 201', async () => {
      const res = await request(app)
        .post('/api/v1/users')
        .send({
          name: 'Test User',
          email: 'test@example.com',
          password: 'Password123!'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data.email).toBe('test@example.com');
      expect(res.body.data).not.toHaveProperty('password');

      userId = res.body.data.id;
    });

    it('should return 422 for invalid email', async () => {
      const res = await request(app)
        .post('/api/v1/users')
        .send({ name: 'Test', email: 'notanemail', password: 'pass123' });

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
    });

    it('should return 409 for duplicate email', async () => {
      await User.create({ name: 'Existing', email: 'test@example.com', password: 'pass' });

      const res = await request(app)
        .post('/api/v1/users')
        .send({ name: 'New', email: 'test@example.com', password: 'pass123' });

      expect(res.status).toBe(409);
    });
  });

  describe('GET /api/v1/users/:id (authenticated)', () => {
    beforeEach(async () => {
      const loginRes = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'test@example.com', password: 'Password123!' });
      authToken = loginRes.body.accessToken;
    });

    it('should return user for authenticated request', async () => {
      const res = await request(app)
        .get(`/api/v1/users/${userId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(userId);
    });

    it('should return 401 for unauthenticated request', async () => {
      const res = await request(app).get(`/api/v1/users/${userId}`);
      expect(res.status).toBe(401);
    });
  });
});
```

## Unit Testing — Python (pytest)

```python
# tests/test_user_service.py
import pytest
from unittest.mock import AsyncMock, patch
from app.services.user_service import UserService
from app.schemas.user import UserCreate
from app.models.user import User

@pytest.mark.asyncio
class TestUserService:

    @pytest.fixture
    def mock_db(self):
        return AsyncMock()

    @pytest.fixture
    def service(self, mock_db):
        return UserService(mock_db)

    async def test_create_user_success(self, service, mock_db):
        mock_db.execute.return_value.scalar_one_or_none.return_value = None

        data = UserCreate(name="Alice", email="alice@example.com", password="Password123!")
        user = await service.create(data)

        mock_db.add.assert_called_once()
        mock_db.flush.assert_called_once()

    async def test_create_user_duplicate_email(self, service, mock_db):
        existing_user = User(id=1, name="Existing", email="alice@example.com")
        mock_db.execute.return_value.scalar_one_or_none.return_value = existing_user

        with pytest.raises(ValueError, match="Email already in use"):
            await service.create(
                UserCreate(name="Alice", email="alice@example.com", password="pass123")
            )

# conftest.py
import pytest
import asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker
from app.main import app
from app.database import Base, get_db

TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"

@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.get_event_loop_policy().new_event_loop()
    yield loop
    loop.close()

@pytest.fixture(scope="function")
async def test_db():
    engine = create_async_engine(TEST_DATABASE_URL)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    Session = async_sessionmaker(engine)
    async with Session() as session:
        yield session
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)

@pytest.fixture(scope="function")
async def client(test_db):
    app.dependency_overrides[get_db] = lambda: test_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()

# Integration test
@pytest.mark.asyncio
async def test_create_user(client):
    response = await client.post("/api/v1/users", json={
        "name": "Alice",
        "email": "alice@test.com",
        "password": "Password123!"
    })
    assert response.status_code == 201
    assert response.json()["data"]["email"] == "alice@test.com"
    assert "password" not in response.json()["data"]
```

## Mocking HTTP Requests (MSW for Node / respx for Python)
```typescript
// Use msw for mocking external APIs in tests
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';

const server = setupServer(
  http.get('https://api.github.com/users/:username', ({ params }) => {
    return HttpResponse.json({
      login: params.username,
      public_repos: 42
    });
  })
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

## Test Coverage
```bash
# Node.js
jest --coverage
# target: >80% overall

# Python
pytest --cov=app --cov-report=html
# target: >80% overall
```

## Testing Best Practices
- ✅ Test behavior, not implementation
- ✅ Use AAA pattern (Arrange, Act, Assert)
- ✅ One assertion per test (ideally)
- ✅ Mock all external dependencies (DB, APIs, email)
- ✅ Use factories for test data
- ✅ Test happy path AND error cases
- ✅ CI gate: block merge if coverage drops below 80%
- ✅ Tests should be independent and repeatable

---
# DAY 20 — Redis: Caching, Sessions & Queues

## What is Redis?
Redis is an in-memory data structure store used as a database, cache, message broker, and queue. It is **blazingly fast** (sub-millisecond latency) and supports rich data structures.

## Setup
```bash
# Install
docker run -d -p 6379:6379 redis:alpine

# Node.js client
npm install ioredis

# Python client
pip install redis[asyncio]
```

## Connection
```typescript
// Node.js
import Redis from 'ioredis';
const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: 6379,
  password: process.env.REDIS_PASSWORD,
  retryDelayOnFailover: 100,
  maxRetriesPerRequest: 3
});
```

```python
# Python
import redis.asyncio as aioredis
redis = aioredis.from_url(
    os.getenv("REDIS_URL", "redis://localhost:6379"),
    encoding="utf-8",
    decode_responses=True
)
```

## Redis Data Structures

### Strings — Simple cache
```typescript
// SET with TTL
await redis.set('user:123', JSON.stringify(user), 'EX', 3600); // 1 hour

// GET
const cached = await redis.get('user:123');
const user = cached ? JSON.parse(cached) : null;

// DELETE
await redis.del('user:123');

// Atomic increment (counters)
await redis.incr('page:home:views');
await redis.incrby('user:123:points', 10);
```

### Hashes — Object storage
```typescript
// Store user session
await redis.hset('session:abc123', {
  userId: '123',
  email: 'alice@example.com',
  role: 'user',
  loginAt: Date.now().toString()
});
await redis.expire('session:abc123', 86400); // 1 day

// Get single field
const userId = await redis.hget('session:abc123', 'userId');

// Get all fields
const session = await redis.hgetall('session:abc123');
```

### Lists — Message queues / activity feeds
```typescript
// Push to list (queue)
await redis.lpush('email:queue', JSON.stringify(emailJob));

// Pop from list (worker)
const job = await redis.brpop('email:queue', 30); // block 30s

// Activity feed (keep last 100)
await redis.lpush(`user:${userId}:feed`, JSON.stringify(activity));
await redis.ltrim(`user:${userId}:feed`, 0, 99);
```

### Sets — Unique memberships
```typescript
// Online users
await redis.sadd('online:users', userId);
await redis.srem('online:users', userId);
const isOnline = await redis.sismember('online:users', userId);
const count = await redis.scard('online:users');

// Token blacklist
await redis.sadd('blacklisted:tokens', token);
const isBlacklisted = await redis.sismember('blacklisted:tokens', token);
```

### Sorted Sets — Leaderboards / Rate limiting
```typescript
// Leaderboard
await redis.zadd('leaderboard', { score: 1500, member: userId });
const top10 = await redis.zrevrange('leaderboard', 0, 9, 'WITHSCORES');
const rank = await redis.zrevrank('leaderboard', userId);

// Sliding window rate limiter
const now = Date.now();
const windowStart = now - 60000; // 1 minute
const key = `rate:${ip}`;

await redis.zremrangebyscore(key, '-inf', windowStart.toString());
const count = await redis.zcard(key);
if (count >= 100) throw new AppError('Rate limit exceeded', 429);
await redis.zadd(key, now, `${now}-${Math.random()}`);
await redis.expire(key, 60);
```

## Caching Patterns

### Cache-Aside (Most common)
```typescript
// cache-aside.ts
const cacheAside = async <T>(
  key: string,
  ttl: number,
  fetcher: () => Promise<T>
): Promise<T> => {
  // 1. Check cache
  const cached = await redis.get(key);
  if (cached) {
    return JSON.parse(cached) as T;
  }

  // 2. Cache miss — fetch from source
  const data = await fetcher();

  // 3. Store in cache
  await redis.set(key, JSON.stringify(data), 'EX', ttl);

  return data;
};

// Usage
const user = await cacheAside(
  `user:${id}`,
  3600,
  () => User.findById(id)
);
```

### Cache Invalidation
```typescript
// Event-driven invalidation
const updateUser = async (id: string, data: Partial<User>) => {
  // Update database
  const user = await User.findByIdAndUpdate(id, data, { new: true });

  // Invalidate related caches
  await redis.del(`user:${id}`);
  await redis.del(`user:email:${user.email}`);

  return user;
};

// Tag-based invalidation
const invalidateUserCaches = async (userId: string) => {
  const keys = await redis.keys(`*user:${userId}*`);
  if (keys.length > 0) await redis.del(...keys);
};
```

## Pub/Sub (WebSocket scaling)
```typescript
// Publisher
const pub = new Redis();
await pub.publish('chat:room:123', JSON.stringify({
  type: 'message',
  userId: '456',
  text: 'Hello!'
}));

// Subscriber (separate connection!)
const sub = new Redis();
await sub.subscribe('chat:room:123');
sub.on('message', (channel, message) => {
  const data = JSON.parse(message);
  // Broadcast to WebSocket clients in this room
  io.to(channel).emit('message', data);
});
```

---

# DAY 21 — WebSockets & Real-Time Communication

## WebSocket vs HTTP vs SSE

| Feature | HTTP | WebSocket | SSE |
|---------|------|-----------|-----|
| Direction | Request/Response | Bidirectional | Server → Client only |
| Connection | New per request | Persistent | Persistent |
| Use Case | REST API | Chat, gaming, collab | Live feeds, notifications |
| Protocol | HTTP/1.1+ | WS (upgrade) | HTTP |

## Socket.IO (Node.js)
```typescript
// server.ts
import { createServer } from 'http';
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: process.env.CLIENT_URL },
  pingTimeout: 60000,
  pingInterval: 25000
});

// Redis adapter for horizontal scaling
const pubClient = createClient({ url: process.env.REDIS_URL });
const subClient = pubClient.duplicate();
await Promise.all([pubClient.connect(), subClient.connect()]);
io.adapter(createAdapter(pubClient, subClient));

// Authentication middleware
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth.token;
    const user = verifyAccessToken(token);
    socket.data.user = user;
    next();
  } catch (err) {
    next(new Error('Unauthorized'));
  }
});

// Connection handler
io.on('connection', (socket) => {
  const userId = socket.data.user.id;
  console.log(`User ${userId} connected: ${socket.id}`);

  // Join personal room
  socket.join(`user:${userId}`);

  // Join chat room
  socket.on('join:room', async (roomId: string) => {
    await socket.join(roomId);
    socket.to(roomId).emit('user:joined', {
      userId,
      socketId: socket.id,
      timestamp: Date.now()
    });
  });

  // Send message
  socket.on('message:send', async (data: { roomId: string; text: string }) => {
    const message = await Message.create({
      roomId: data.roomId,
      userId,
      text: data.text
    });

    io.to(data.roomId).emit('message:new', {
      id: message.id,
      userId,
      text: data.text,
      createdAt: message.createdAt
    });
  });

  // Typing indicator
  socket.on('typing:start', (roomId: string) => {
    socket.to(roomId).emit('typing:start', { userId });
  });

  socket.on('typing:stop', (roomId: string) => {
    socket.to(roomId).emit('typing:stop', { userId });
  });

  // Disconnect
  socket.on('disconnect', () => {
    console.log(`User ${userId} disconnected`);
    io.emit('user:offline', { userId });
  });
});
```

## FastAPI WebSockets
```python
# routers/chat.py
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends
from app.websocket_manager import ConnectionManager
from app.middleware.auth import ws_authenticate

router = APIRouter()
manager = ConnectionManager()

# connection_manager.py
class ConnectionManager:
    def __init__(self):
        self.active: dict[str, list[WebSocket]] = {}  # room_id → [websockets]

    async def connect(self, room_id: str, websocket: WebSocket):
        await websocket.accept()
        if room_id not in self.active:
            self.active[room_id] = []
        self.active[room_id].append(websocket)

    def disconnect(self, room_id: str, websocket: WebSocket):
        if room_id in self.active:
            self.active[room_id].remove(websocket)

    async def broadcast(self, room_id: str, message: dict):
        for ws in self.active.get(room_id, []):
            try:
                await ws.send_json(message)
            except Exception:
                pass

@router.websocket("/ws/{room_id}")
async def websocket_endpoint(
    websocket: WebSocket,
    room_id: str,
    user = Depends(ws_authenticate)
):
    await manager.connect(room_id, websocket)
    await manager.broadcast(room_id, {
        "type": "user_joined",
        "userId": user.id
    })
    try:
        while True:
            data = await websocket.receive_json()
            if data["type"] == "message":
                await manager.broadcast(room_id, {
                    "type": "message",
                    "userId": user.id,
                    "text": data["text"],
                    "timestamp": datetime.now().isoformat()
                })
    except WebSocketDisconnect:
        manager.disconnect(room_id, websocket)
        await manager.broadcast(room_id, {
            "type": "user_left",
            "userId": user.id
        })
```

## Server-Sent Events (SSE) — One-way streaming
```typescript
// Express SSE endpoint
app.get('/api/events', authenticate, (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  // Send heartbeat
  const heartbeat = setInterval(() => {
    res.write('event: heartbeat\ndata: {}\n\n');
  }, 30000);

  // Subscribe to Redis channel
  const sub = new Redis();
  sub.subscribe(`user:${req.user!.id}:notifications`);
  sub.on('message', (_, message) => {
    res.write(`event: notification\ndata: ${message}\n\n`);
  });

  req.on('close', () => {
    clearInterval(heartbeat);
    sub.unsubscribe();
    sub.quit();
  });
});
```

---

# DAY 22 — Background Jobs & Message Queues

## Why Background Jobs?
- Send emails without blocking the API response
- Process images/videos asynchronously
- Generate reports in the background
- Retry failed operations automatically

## BullMQ (Node.js — Redis-backed)
```typescript
// queues/emailQueue.ts
import { Queue, Worker, Job } from 'bullmq';
import { connection } from '../config/redis';
import { sendEmail } from '../services/emailService';

interface EmailJobData {
  to: string;
  subject: string;
  template: string;
  variables: Record<string, string>;
}

// Define queue
export const emailQueue = new Queue<EmailJobData>('email', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 500 }
  }
});

// Add jobs
export const queueWelcomeEmail = (user: { email: string; name: string }) => {
  return emailQueue.add('welcome', {
    to: user.email,
    subject: 'Welcome to MyApp!',
    template: 'welcome',
    variables: { name: user.name }
  });
};

// Worker (separate process)
const emailWorker = new Worker<EmailJobData>('email', async (job: Job) => {
  const { to, subject, template, variables } = job.data;

  job.log(`Sending ${template} email to ${to}`);
  await sendEmail({ to, subject, template, variables });
  job.log(`Email sent successfully to ${to}`);

}, {
  connection,
  concurrency: 5,  // process 5 jobs simultaneously
});

emailWorker.on('completed', (job) => {
  console.log(`Job ${job.id} completed`);
});

emailWorker.on('failed', (job, err) => {
  console.error(`Job ${job?.id} failed:`, err.message);
});
```

## Celery (Python — Redis/RabbitMQ broker)
```python
# celery_app.py
from celery import Celery
from celery.utils.log import get_task_logger
import os

celery = Celery(
    "myapp",
    broker=os.getenv("REDIS_URL", "redis://localhost:6379/0"),
    backend=os.getenv("REDIS_URL", "redis://localhost:6379/0"),
    include=["app.tasks.email", "app.tasks.reports"]
)

celery.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    task_time_limit=300,     # 5 minutes hard limit
    task_soft_time_limit=240 # 4 minutes soft limit
)

# tasks/email.py
from app.celery_app import celery
from app.services.email import send_email_service

logger = get_task_logger(__name__)

@celery.task(
    bind=True,
    max_retries=3,
    default_retry_delay=60,
    name="email.send_welcome"
)
def send_welcome_email(self, user_id: int):
    try:
        from app.models.user import User
        from app.database import get_sync_db

        db = next(get_sync_db())
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            logger.warning(f"User {user_id} not found for welcome email")
            return

        send_email_service(
            to=user.email,
            subject="Welcome!",
            template="welcome",
            variables={"name": user.name}
        )
        logger.info(f"Welcome email sent to {user.email}")

    except Exception as exc:
        logger.error(f"Failed to send email: {exc}")
        raise self.retry(exc=exc)

# Chaining tasks
from celery import chain, group, chord

# Chain: run sequentially
result = chain(
    process_image.s(image_id),
    generate_thumbnail.s(),
    update_product.s(product_id)
).apply_async()

# Group: run in parallel
result = group(
    send_email.s(user_id) for user_id in user_ids
).apply_async()

# Call from FastAPI
@router.post("/register")
async def register(data: UserCreate, background_tasks: BackgroundTasks):
    user = await user_service.create(data)
    # Non-blocking Celery task
    send_welcome_email.delay(user.id)
    return user
```

## Apache Kafka (Event Streaming)
```typescript
// kafka/producer.ts
import { Kafka, Partitioners } from 'kafkajs';

const kafka = new Kafka({
  clientId: 'my-backend',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092'],
  retry: { retries: 5 }
});

export const producer = kafka.producer({
  createPartitioner: Partitioners.LegacyPartitioner
});

export const publishEvent = async (topic: string, event: object) => {
  await producer.send({
    topic,
    messages: [{
      key: (event as any).id || Date.now().toString(),
      value: JSON.stringify(event),
      headers: {
        'content-type': 'application/json',
        'event-version': '1.0'
      }
    }]
  });
};

// kafka/consumer.ts
export const createConsumer = async (groupId: string, topics: string[]) => {
  const consumer = kafka.consumer({ groupId });
  await consumer.connect();
  await consumer.subscribe({ topics, fromBeginning: false });

  await consumer.run({
    eachMessage: async ({ topic, partition, message }) => {
      const event = JSON.parse(message.value!.toString());
      console.log(`Processing ${topic} event:`, event);

      try {
        await processEvent(topic, event);
        // Offset is committed automatically
      } catch (err) {
        // Route to dead letter queue
        await publishEvent(`${topic}.dlq`, {
          originalEvent: event,
          error: err.message,
          timestamp: Date.now()
        });
      }
    }
  });
};

// Usage in order service
await publishEvent('order.created', {
  id: order.id,
  userId: order.userId,
  items: order.items,
  total: order.total,
  timestamp: Date.now()
});
```

---

# DAY 23 — System Design Fundamentals

## How to Approach System Design

### Framework (5 Steps)
```
1. REQUIREMENTS (5 min)
   - Functional: What should the system do?
   - Non-functional: Scale, latency, availability, consistency

2. CAPACITY ESTIMATION (5 min)
   - DAU (Daily Active Users)
   - Read/Write ratio
   - Storage needed
   - Bandwidth required

3. API DESIGN (5 min)
   - Define core endpoints
   - Request/response schemas

4. HIGH-LEVEL DESIGN (15 min)
   - Draw components: clients, servers, databases, caches, queues
   - Data flow between components

5. DEEP DIVE (10 min)
   - Focus on bottlenecks
   - Discuss trade-offs
   - Address failure scenarios
```

## CAP Theorem

```
        C (Consistency)
       / \
      /   \
     /     \
    /       \
   /   Pick   \
  /    Two!    \
 /______________\
A               P
(Availability)  (Partition Tolerance)
```

| System Type | Sacrifice | Examples | Use When |
|-------------|----------|---------|---------|
| **CP** | Availability | HBase, MongoDB (strong), ZooKeeper | Banking, coordination |
| **AP** | Consistency | Cassandra, CouchDB, DynamoDB | Social feeds, shopping carts |

> **Note**: P (Partition Tolerance) is always required in distributed systems. You only choose between C and A.

## Scaling Strategies

### Horizontal vs Vertical
```
Vertical Scaling (Scale Up):        Horizontal Scaling (Scale Out):
├── Bigger server                   ├── More servers
├── More CPU/RAM                    ├── Load balancer distributes traffic
├── Limited ceiling                 ├── Stateless services required
└── Single point of failure         └── Commodity hardware
```

### Load Balancing Algorithms
```
Round Robin:        Request 1 → Server A, Request 2 → Server B, ...
Least Connections:  Send to server with fewest active connections
IP Hash:            Hash client IP → always same server (sticky sessions)
Weighted:           Server A (weight 3) → Server B (weight 1) = 75%/25% split
```

## Database Scaling

### Read Replicas
```
                    ┌─────────────┐
                    │   Primary   │  ← Writes go here
                    └──────┬──────┘
                    Replication
              ┌─────────┴──────────┐
         ┌────▼────┐          ┌────▼────┐
         │Replica 1│          │Replica 2│  ← Reads distributed here
         └─────────┘          └─────────┘
```

### Sharding (Horizontal Partitioning)
```
Hash Sharding:   user_id % 4 → Shard 0, 1, 2, or 3
Range Sharding:  A-M → Shard 1, N-Z → Shard 2
Geographic:      US users → US shard, EU users → EU shard
```

## Caching Architecture
```
Request flow with multi-layer cache:

Client
  → CDN cache (static assets, 1yr TTL)
  → Application cache (Redis, 1hr TTL)
  → Database query cache (5min TTL)
  → Database (source of truth)
```

## Designing URL Shortener

### Requirements
- Functional: Shorten URL, redirect short → long, analytics
- Non-functional: 100M URLs, 1000 redirects/sec, 10ms latency

### Capacity
```
Storage:  100M URLs × 500 bytes = 50GB
Traffic:  1000 redirects/sec = 86M/day
Read/Write ratio: 100:1 (heavy reads)
```

### Design
```
POST /api/shorten
  → Validate URL
  → Generate 7-char hash (base62: a-z A-Z 0-9 = 62^7 = 3.5T unique)
  → Store {hash: original_url} in PostgreSQL
  → Cache in Redis (TTL 24h)
  → Return short URL

GET /{hash}
  → Check Redis cache first
  → If miss: query PostgreSQL
  → 301 Redirect to original URL
  → Async: increment click counter in Redis, batch-write to analytics DB
```

## Designing a Rate Limiter

### Algorithms
```
Token Bucket:    Tokens added at fixed rate. Request consumes token.
Leaky Bucket:    Queue of fixed size. Requests processed at fixed rate.
Fixed Window:    Count per time window. Simple but has edge-case spikes.
Sliding Window:  More accurate. Uses Redis sorted set with timestamps.
```

### Redis Sliding Window Implementation
```typescript
const checkRateLimit = async (key: string, limit: number, window: number) => {
  const now = Date.now();
  const start = now - window * 1000;

  // Remove old entries
  await redis.zremrangebyscore(key, '-inf', start.toString());

  // Count current entries
  const count = await redis.zcard(key);
  if (count >= limit) {
    return { allowed: false, remaining: 0 };
  }

  // Add current request
  await redis.zadd(key, now, `${now}-${Math.random()}`);
  await redis.expire(key, window);

  return { allowed: true, remaining: limit - count - 1 };
};
```

## Reliability Patterns

### Circuit Breaker
```typescript
// States: CLOSED → OPEN → HALF_OPEN → CLOSED

class CircuitBreaker {
  private failures = 0;
  private state: 'CLOSED' | 'OPEN' | 'HALF_OPEN' = 'CLOSED';
  private nextAttempt = Date.now();

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === 'OPEN') {
      if (Date.now() < this.nextAttempt) {
        throw new Error('Circuit OPEN — service unavailable');
      }
      this.state = 'HALF_OPEN';
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure();
      throw err;
    }
  }

  private onSuccess() {
    this.failures = 0;
    this.state = 'CLOSED';
  }

  private onFailure() {
    this.failures++;
    if (this.failures >= 5) {
      this.state = 'OPEN';
      this.nextAttempt = Date.now() + 60000; // wait 1 min
    }
  }
}
```

---

# DAY 24 — Docker & Deployment

## Why Docker?
- Consistent environments (dev = staging = production)
- Easy deployment and scaling
- Dependency isolation
- Works on any machine

## Dockerfile — Python/FastAPI
```dockerfile
# Multi-stage build
FROM python:3.12-slim AS base

# Install system deps
RUN apt-get update && apt-get install -y \
    libpq-dev gcc \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python deps
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

FROM base AS development
COPY . .
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]

FROM base AS production
# Non-root user (security)
RUN addgroup --system app && adduser --system --group app
COPY --chown=app:app . .
USER app
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "4"]
```

## Dockerfile — Node.js
```dockerfile
FROM node:24-alpine AS base
WORKDIR /app
COPY package*.json ./

FROM base AS deps
RUN npm ci --only=production

FROM base AS build
RUN npm ci
COPY . .
RUN npm run build

FROM base AS production
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build --chown=nodejs:nodejs /app/dist ./dist
USER nodejs
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:3000/health || exit 1
CMD ["node", "dist/app.js"]
```

## Docker Compose
```yaml
# compose.yaml
version: '3.8'

services:
  api:
    build:
      context: .
      target: development
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=development
      - DATABASE_URL=postgresql://postgres:password@postgres:5432/myapp
      - REDIS_URL=redis://redis:6379
    volumes:
      - .:/app
      - /app/node_modules
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy

  postgres:
    image: postgres:18-alpine
    environment:
      POSTGRES_DB: myapp
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: password
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:8-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 5

  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf:ro
      - ./ssl:/etc/nginx/ssl:ro
    depends_on:
      - api

volumes:
  postgres_data:
  redis_data:
```

## Nginx Configuration
```nginx
# nginx.conf
events { worker_connections 1024; }

http {
    upstream api {
        server api:3000;
        keepalive 32;
    }

    # Rate limiting
    limit_req_zone $binary_remote_addr zone=api:10m rate=100r/m;

    server {
        listen 80;
        server_name myapp.com;
        return 301 https://$host$request_uri;
    }

    server {
        listen 443 ssl http2;
        server_name myapp.com;

        ssl_certificate /etc/nginx/ssl/cert.pem;
        ssl_certificate_key /etc/nginx/ssl/key.pem;
        ssl_protocols TLSv1.2 TLSv1.3;

        # Security headers
        add_header X-Frame-Options DENY;
        add_header X-Content-Type-Options nosniff;
        add_header Strict-Transport-Security "max-age=31536000" always;

        location /api/ {
            limit_req zone=api burst=20 nodelay;
            proxy_pass http://api;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Request-ID $request_id;
            proxy_read_timeout 60s;
        }

        location /ws/ {
            proxy_pass http://api;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection "upgrade";
        }
    }
}
```

## GitHub Actions CI/CD
```yaml
# .github/workflows/deploy.yml
name: CI/CD

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:18
        env:
          POSTGRES_PASSWORD: postgres
          POSTGRES_DB: test_db
        ports: ['5432:5432']
        options: --health-cmd pg_isready --health-interval 10s

      redis:
        image: redis:8
        ports: ['6379:6379']
        options: --health-cmd "redis-cli ping" --health-interval 10s

    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Lint
        run: npm run lint

      - name: Type check
        run: npm run type-check

      - name: Run tests
        run: npm test -- --coverage
        env:
          DATABASE_URL: postgresql://postgres:postgres@localhost:5432/test_db
          REDIS_URL: redis://localhost:6379

      - name: Coverage gate (80%+)
        run: npm run coverage:check

  deploy:
    needs: test
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/main'
    steps:
      - uses: actions/checkout@v4

      - name: Build Docker image
        run: docker build -t myapp:${{ github.sha }} --target production .

      - name: Push to GHCR
        run: |
          echo ${{ secrets.GITHUB_TOKEN }} | docker login ghcr.io -u $ --password-stdin
          docker tag myapp:${{ github.sha }} ghcr.io/${{ github.repository }}/myapp:latest
          docker push ghcr.io/${{ github.repository }}/myapp:latest

      - name: Deploy to Render
        run: curl -X POST ${{ secrets.RENDER_DEPLOY_HOOK }}
```

---

# DAY 25 — AI/LLM Backend Integration

## Why Backend Engineers Need AI Skills
- AI APIs are now infrastructure — like databases were 10 years ago
- RAG pipelines require backend engineering: databases, APIs, streaming
- Production AI requires: rate limiting, caching, error handling, observability

## LLM API Integration

### OpenAI API (Python)
```python
# services/ai_service.py
from openai import AsyncOpenAI
from app.config import settings

client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)

async def chat_completion(
    messages: list[dict],
    model: str = "gpt-4o",
    temperature: float = 0.7,
    max_tokens: int = 1000
) -> str:
    response = await client.chat.completions.create(
        model=model,
        messages=messages,
        temperature=temperature,
        max_tokens=max_tokens
    )
    return response.choices[0].message.content

# Streaming
async def chat_stream(messages: list[dict]):
    stream = await client.chat.completions.create(
        model="gpt-4o",
        messages=messages,
        stream=True
    )
    async for chunk in stream:
        if chunk.choices[0].delta.content is not None:
            yield chunk.choices[0].delta.content
```

### Streaming FastAPI Endpoint
```python
# routers/ai.py
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from app.services.ai_service import chat_stream

router = APIRouter()

@router.post("/chat/stream")
async def stream_chat(body: ChatRequest):
    async def generate():
        async for token in chat_stream(body.messages):
            yield f"data: {json.dumps({'token': token})}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no"  # Disable Nginx buffering
        }
    )
```

## RAG Pipeline (Retrieval Augmented Generation)
```python
# services/rag_service.py
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_openai import OpenAIEmbeddings, ChatOpenAI
from langchain_postgres import PGVector
from langchain.schema import Document

COLLECTION_NAME = "documents"
CONNECTION_STRING = settings.DATABASE_URL

class RAGService:
    def __init__(self):
        self.embeddings = OpenAIEmbeddings(model="text-embedding-3-small")
        self.llm = ChatOpenAI(model="gpt-4o", temperature=0)
        self.vectorstore = PGVector(
            collection_name=COLLECTION_NAME,
            connection_string=CONNECTION_STRING,
            embedding_function=self.embeddings
        )

    async def ingest_document(self, text: str, metadata: dict) -> int:
        """Split, embed, and store document in pgvector"""
        splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=200
        )
        chunks = splitter.create_documents([text], metadatas=[metadata])
        self.vectorstore.add_documents(chunks)
        return len(chunks)

    async def query(self, question: str, k: int = 5) -> dict:
        """Retrieve relevant chunks and generate answer"""
        # Retrieve relevant documents
        docs = self.vectorstore.similarity_search_with_score(question, k=k)

        # Build context
        context = "\n\n".join([
            f"Source: {doc.metadata.get('source', 'Unknown')}\n{doc.page_content}"
            for doc, score in docs if score > 0.7
        ])

        # Generate answer
        prompt = f"""Answer the question based only on the provided context.
If the context doesn't contain the answer, say "I don't have information about this."

Context:
{context}

Question: {question}"""

        response = await self.llm.ainvoke([{"role": "user", "content": prompt}])

        return {
            "answer": response.content,
            "sources": [
                {"content": doc.page_content[:200], "score": float(score)}
                for doc, score in docs
            ]
        }
```

## Semantic Caching (Reduce API Costs)
```python
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

class SemanticCache:
    def __init__(self, redis, embedder, threshold: float = 0.95):
        self.redis = redis
        self.embedder = embedder
        self.threshold = threshold

    async def get(self, query: str) -> str | None:
        query_embedding = await self.embedder.aembed_query(query)
        keys = await self.redis.keys("semantic_cache:*")

        for key in keys:
            cached = await self.redis.hgetall(key)
            stored_emb = json.loads(cached["embedding"])
            similarity = cosine_similarity([query_embedding], [stored_emb])[0][0]

            if similarity >= self.threshold:
                await self.redis.expire(key, 3600)  # reset TTL
                return cached["response"]
        return None

    async def set(self, query: str, response: str):
        embedding = await self.embedder.aembed_query(query)
        cache_key = f"semantic_cache:{hashlib.md5(query.encode()).hexdigest()}"
        await self.redis.hset(cache_key, mapping={
            "query": query,
            "response": response,
            "embedding": json.dumps(embedding)
        })
        await self.redis.expire(cache_key, 3600)
```

## Production AI Best Practices
- ✅ Never put API keys in code — use environment variables
- ✅ Rate limit LLM calls per user (they're expensive)
- ✅ Implement semantic caching to reduce costs
- ✅ Stream responses for better UX
- ✅ Validate and sanitize LLM output before storing
- ✅ Add prompt injection protection
- ✅ Log every LLM call with tokens used + cost
- ✅ Handle API errors gracefully (timeouts, rate limits)
- ✅ Use LangSmith / Phoenix for observability

---

# QUICK REFERENCE — Most Common Patterns

## API Response Shape (Standard)
```typescript
// Success
{
  "success": true,
  "data": { ... },
  "message": "Optional message",
  "meta": {
    "page": 1, "limit": 10, "total": 100
  }
}

// Error
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Email is invalid",
    "statusCode": 422,
    "requestId": "abc-123"
  }
}
```

## Environment Variables Template
```env
# Server
NODE_ENV=development
PORT=3000

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/myapp

# Redis
REDIS_URL=redis://localhost:6379

# Auth
JWT_ACCESS_SECRET=your-super-secret-access-key-min-32-chars
JWT_REFRESH_SECRET=your-super-secret-refresh-key-min-32-chars
JWT_ACCESS_EXPIRY=15m
JWT_REFRESH_EXPIRY=7d

# External APIs
OPENAI_API_KEY=sk-...
SENDGRID_API_KEY=SG...

# Monitoring
SENTRY_DSN=https://...@sentry.io/...
```

## Cursor-Based Pagination
```typescript
// Request: GET /api/posts?cursor=abc123&limit=10
// Response:
{
  "data": [...],
  "nextCursor": "def456",  // null if no more pages
  "hasMore": true
}

// Query
const posts = await Post.find(
  cursor ? { _id: { $lt: cursor } } : {}
)
.sort({ _id: -1 })
.limit(limit + 1); // fetch one extra to know if there's more

const hasMore = posts.length > limit;
const items = posts.slice(0, limit);
const nextCursor = hasMore ? items[items.length - 1]._id : null;
```

## Security Checklist for Every API
```
✅ Input validation on ALL endpoints (Zod/Pydantic)
✅ Authentication (JWT) on protected routes
✅ Authorization (RBAC) on sensitive operations
✅ Rate limiting on auth and sensitive endpoints
✅ HTTPS in production
✅ Helmet.js / security headers
✅ SQL injection prevention (parameterized queries / ORM)
✅ XSS prevention (sanitize HTML input)
✅ CORS properly configured (not *)
✅ Environment variables for all secrets
✅ Never return password hashes in responses
✅ Log security events (login, password change, permission denied)
✅ OWASP ZAP scan before production deploy
```

## HTTP Status Codes — Quick Reference
```
200 OK           — GET, PUT, PATCH success
201 Created      — POST success
204 No Content   — DELETE success
400 Bad Request  — Malformed request
401 Unauthorized — Not authenticated
403 Forbidden    — Authenticated but not authorized
404 Not Found    — Resource doesn't exist
409 Conflict     — Resource already exists
422 Unprocessable — Validation failed
429 Too Many Requests — Rate limited
500 Internal Server Error — Bug in your code
503 Service Unavailable — Server overloaded/maintenance
```

---

> **Remember: Backend engineering is fundamentally about moving data reliably, securely, and efficiently.**
>
> Every system you build answers: How do I get data from A to B, make sure it's right, keep it safe, and scale when millions of people need it?
>
> Keep building. Keep shipping. 🚀

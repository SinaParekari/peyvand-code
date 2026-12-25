[English](backend/peyvand/README.md) | [فارسی](README.fa.md)

# PEYVAND

### Connecting People. Building Networks.

**PEYVAND** is a network marketing (Multi-Level Marketing / MLM) management platform designed to centralize and simplify the management of multi-level business networks.

The platform provides an integrated environment where members, administrators, and managers can manage their activities, monitor network structures, process orders, track financial transactions, and calculate commissions through a unified system.

Unlike a basic referral management application, PEYVAND aims to cover the operational and financial aspects of network marketing, connecting member management, product sales, wallet operations, and commission calculations within a structured architecture.

## Project Overview

PEYVAND is built around a multi-level referral network in which members can introduce new members and develop their own networks. The system tracks sponsor relationships and network hierarchy, providing the foundation for calculating commissions based on business activities and network performance.

The platform is designed to support several core business processes:

- **Network Management:** Organizing members into a structured referral hierarchy and tracking sponsor relationships.
- **Sales Management:** Managing products, customer orders, pricing, and order lifecycles.
- **Financial Management:** Tracking wallet balances, financial transactions, top-ups, and payout requests.
- **Commission Management:** Calculating and managing Unilevel commissions, Matching Bonuses, and Rank Bonuses.
- **Member Management:** Handling registration, approval, membership status, and member profiles.
- **Administrative Control:** Providing management capabilities for monitoring and controlling platform operations.

## Project Goals

The main goals of PEYVAND are to:

- Provide a centralized system for managing network marketing operations.
- Automate commission calculations and reduce manual processing.
- Maintain accurate financial records through wallet transactions and ledger entries.
- Provide transparency into member networks and business activities.
- Establish a modular and maintainable software architecture.
- Support future expansion through independent frontend and backend applications.

## Architecture & Design Philosophy

PEYVAND follows a separated frontend and backend architecture, allowing each application to evolve independently.

The backend handles business logic, authentication, data validation, financial operations, and commission processing, while the frontend provides an interface for members and administrators.

Docker and Docker Compose are used to containerize and orchestrate the application services, making deployment and environment management easier.

The project is developed with an emphasis on maintainability, data consistency, and clear separation of responsibilities.
## Features

### Member Management
- Member registration and approval workflow
- Member profiles and account management
- Sponsor and referral relationships
- Multi-level network structure

### Products & Orders
- Product catalog management
- Order creation and tracking
- Customer and member order management
- Order payment processing

### Wallet & Payments
- Digital wallet management
- Wallet transactions and ledger
- Wallet top-ups
- Payout requests
- Zibal payment gateway integration

### Commission System
- Unilevel Commission
- Matching Bonus
- Rank Bonus
- Monthly commission cycles

## Technology Stack

| Component | Technology |
|---|---|
| Backend | Python, Django, Django REST Framework |
| Frontend | React, JavaScript |
| Styling | Tailwind CSS |
| Build Tool | Vite |
| Database | PostgreSQL |
| Web Server | Nginx |
| Containerization | Docker, Docker Compose |
| Authentication | JWT |

## Quick Start

### Prerequisites

- Git
- Docker
- Docker Compose

### 1. Clone the Repository

```bash
git clone https://github.com/SinaParekari/peyvand-code.git
cd peyvand-code
```

### 2. Configure Environment Variables

Copy the example environment file:

**Windows:**
```cmd
copy .env.example .env
```

**Linux / macOS:**
```bash
cp .env.example .env
```

Configure the required values in `backend/peyvand/.env`, including database credentials, Django secret key, allowed hosts, and payment gateway settings.

### 3. Pull Docker Images

```bash
docker compose pull
```

### 4. Start the Application

```bash
docker compose up -d
```

### 5. Apply Database Migrations

```bash
docker compose exec backend python manage.py migrate
```

### 6. Create an Admin Account

```bash
docker compose exec backend python manage.py createsuperuser
```

## Application URLs

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:8000 |
| Django Admin | http://localhost:8000/admin/ |

## Docker Images

Official PEYVAND Docker images:

**Backend**
```bash
docker pull sinaparekari/peyvand-backend:v1.2.0
```

**Frontend**
```bash
docker pull sinaparekari/peyvand-frontend:v1.2.0
```

## Useful Docker Commands

Start services:
```bash
docker compose up -d
```

Stop services:
```bash
docker compose down
```

View logs:
```bash
docker compose logs -f
```

Check running containers:
```bash
docker compose ps
```

Update images:
```bash
docker compose pull
docker compose up -d
```

## Project Structure

```text
peyvand-code/
├── backend/
│   └── peyvand/
├── frontend/
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

## Security

- Never commit your `backend/peyvand/.env` file.
- Use strong database credentials.
- Keep Django `DEBUG=False` in production.
- Use HTTPS for public deployments.
- Keep secret keys and payment gateway credentials private.

## Project

**PEYVAND — Connecting People. Building Networks.**

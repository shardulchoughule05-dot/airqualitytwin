"""
AURA-Twin: AI-Powered Air Pollution Digital Twin (Pune)
Main FastAPI Application Entrypoint
"""

from dotenv import load_dotenv
load_dotenv()

import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.db import init_connection_pool
from app.simulator import simulator_instance
from app.ml.model import get_or_load_model
from app.routes.telemetry import router as telemetry_router
from app.routes.simulation import router as simulation_router
from app.routes.system import router as system_router
from app.routes.auth import router as auth_router
from app.routes.analytics import router as analytics_router
from app.routes.admin import router as admin_router

# Configure structured logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("aura_twin.main")

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Lifecycle manager for FastAPI application."""
    logger.info("Initializing AURA-Twin backend services...")

    # 1. Warm up MySQL connection pool
    try:
        init_connection_pool()
        logger.info("Database connection pool initialized.")
    except Exception as e:
        logger.warning(f"Database pool will reconnect on demand: {e}")

    # 2. Warm up Scikit-Learn Model
    try:
        get_or_load_model()
        logger.info("ML regression model loaded and verified.")
    except Exception as e:
        logger.error(f"Error loading ML model: {e}")

    # 3. Start IoT Telemetry Simulator Background Worker
    simulator_instance.start()
    logger.info("Virtual sensor simulator running.")

    yield

    # Shutdown
    logger.info("Shutting down AURA-Twin simulator...")
    simulator_instance.stop()

app = FastAPI(
    title="AURA-Twin: AI Air Quality Digital Twin API",
    description=(
        "Production-grade DBMS + AI Digital Twin Backend for Pune Air Quality.\n"
        "Features MySQL 8 triggers, stored procedures, composite indexes, views, and ML what-if simulations."
    ),
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# Enable CORS for Frontend Dev Server and Docker environments
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API Routers
app.include_router(auth_router)
app.include_router(telemetry_router)
app.include_router(simulation_router)
app.include_router(system_router)
app.include_router(analytics_router)
app.include_router(admin_router)

@app.get("/", tags=["Health"])
def health_check():
    return {
        "status": "online",
        "system": "AURA-Twin: AI-Powered Air Pollution Digital Twin",
        "database": "MySQL 8.0 (Relational 3NF with Triggers & Procedures)",
        "docs": "/docs",
        "version": "1.0.0",
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)

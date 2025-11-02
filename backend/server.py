from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")


# Define Models
class Payment(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    payee_name: str
    amount: float
    due_date: str  # Format: YYYY-MM-DD
    description: str = ""
    status: str = "pending"  # pending, paid
    payment_method: Optional[str] = None  # gpay, phonepe, paytm, etc.
    recurring: bool = False
    upi_id: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    paid_at: Optional[datetime] = None

class PaymentCreate(BaseModel):
    payee_name: str
    amount: float
    due_date: str
    description: str = ""
    recurring: bool = False
    upi_id: Optional[str] = None

class PaymentUpdate(BaseModel):
    payee_name: Optional[str] = None
    amount: Optional[float] = None
    due_date: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    payment_method: Optional[str] = None
    recurring: Optional[bool] = None
    upi_id: Optional[str] = None

class PaymentEdit(BaseModel):
    payee_name: str
    amount: float
    due_date: str
    description: str = ""
    recurring: bool = False
    upi_id: Optional[str] = None


# Routes
@api_router.get("/")
async def root():
    return {"message": "Payment Tracker API"}

@api_router.post("/payments", response_model=Payment)
async def create_payment(input: PaymentCreate):
    payment_dict = input.model_dump()
    payment_obj = Payment(**payment_dict)
    
    # Convert to dict and serialize datetime to ISO string for MongoDB
    doc = payment_obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    if doc['paid_at']:
        doc['paid_at'] = doc['paid_at'].isoformat()
    
    await db.payments.insert_one(doc)
    return payment_obj

@api_router.get("/payments", response_model=List[Payment])
async def get_payments():
    payments = await db.payments.find({}, {"_id": 0}).to_list(1000)
    
    # Convert ISO string timestamps back to datetime objects
    for payment in payments:
        if isinstance(payment['created_at'], str):
            payment['created_at'] = datetime.fromisoformat(payment['created_at'])
        if payment.get('paid_at') and isinstance(payment['paid_at'], str):
            payment['paid_at'] = datetime.fromisoformat(payment['paid_at'])
    
    # Sort by due_date
    payments.sort(key=lambda x: x['due_date'])
    return payments

@api_router.get("/payments/pending", response_model=List[Payment])
async def get_pending_payments():
    payments = await db.payments.find({"status": "pending"}, {"_id": 0}).to_list(1000)
    
    for payment in payments:
        if isinstance(payment['created_at'], str):
            payment['created_at'] = datetime.fromisoformat(payment['created_at'])
        if payment.get('paid_at') and isinstance(payment['paid_at'], str):
            payment['paid_at'] = datetime.fromisoformat(payment['paid_at'])
    
    payments.sort(key=lambda x: x['due_date'])
    return payments

@api_router.get("/payments/overdue", response_model=List[Payment])
async def get_overdue_payments():
    today = datetime.now(timezone.utc).date().isoformat()
    payments = await db.payments.find(
        {"status": "pending", "due_date": {"$lt": today}},
        {"_id": 0}
    ).to_list(1000)
    
    for payment in payments:
        if isinstance(payment['created_at'], str):
            payment['created_at'] = datetime.fromisoformat(payment['created_at'])
        if payment.get('paid_at') and isinstance(payment['paid_at'], str):
            payment['paid_at'] = datetime.fromisoformat(payment['paid_at'])
    
    return payments

@api_router.get("/payments/{payment_id}", response_model=Payment)
async def get_payment(payment_id: str):
    payment = await db.payments.find_one({"id": payment_id}, {"_id": 0})
    
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    
    if isinstance(payment['created_at'], str):
        payment['created_at'] = datetime.fromisoformat(payment['created_at'])
    if payment.get('paid_at') and isinstance(payment['paid_at'], str):
        payment['paid_at'] = datetime.fromisoformat(payment['paid_at'])
    
    return payment

@api_router.put("/payments/{payment_id}", response_model=Payment)
async def update_payment(payment_id: str, update: PaymentUpdate):
    payment = await db.payments.find_one({"id": payment_id}, {"_id": 0})
    
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    
    update_data = update.model_dump(exclude_unset=True)
    
    # If marking as paid and payment is recurring, create next month's payment
    if update_data.get('status') == 'paid' and payment.get('recurring'):
        update_data['paid_at'] = datetime.now(timezone.utc).isoformat()
        
        # Create next month's payment
        from dateutil.relativedelta import relativedelta
        try:
            current_due = datetime.fromisoformat(payment['due_date']).date()
            next_due = current_due + relativedelta(months=1)
            
            next_payment = PaymentCreate(
                payee_name=payment['payee_name'],
                amount=payment['amount'],
                due_date=next_due.isoformat(),
                description=payment['description'],
                recurring=True,
                upi_id=payment.get('upi_id')
            )
            await create_payment(next_payment)
        except:
            pass  # If date parsing fails, don't create next payment
    
    # Update the payment
    await db.payments.update_one(
        {"id": payment_id},
        {"$set": update_data}
    )
    
    # Fetch and return updated payment
    updated_payment = await db.payments.find_one({"id": payment_id}, {"_id": 0})
    
    if isinstance(updated_payment['created_at'], str):
        updated_payment['created_at'] = datetime.fromisoformat(updated_payment['created_at'])
    if updated_payment.get('paid_at') and isinstance(updated_payment['paid_at'], str):
        updated_payment['paid_at'] = datetime.fromisoformat(updated_payment['paid_at'])
    
    return updated_payment

@api_router.put("/payments/{payment_id}/edit", response_model=Payment)
async def edit_payment(payment_id: str, edit_data: PaymentEdit):
    payment = await db.payments.find_one({"id": payment_id}, {"_id": 0})
    
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    
    # Update payment details
    update_data = edit_data.model_dump()
    await db.payments.update_one(
        {"id": payment_id},
        {"$set": update_data}
    )
    
    # Fetch and return updated payment
    updated_payment = await db.payments.find_one({"id": payment_id}, {"_id": 0})
    
    if isinstance(updated_payment['created_at'], str):
        updated_payment['created_at'] = datetime.fromisoformat(updated_payment['created_at'])
    if updated_payment.get('paid_at') and isinstance(updated_payment['paid_at'], str):
        updated_payment['paid_at'] = datetime.fromisoformat(updated_payment['paid_at'])
    
    return updated_payment

@api_router.delete("/payments/{payment_id}")
async def delete_payment(payment_id: str):
    result = await db.payments.delete_one({"id": payment_id})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Payment not found")
    
    return {"message": "Payment deleted successfully"}


# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
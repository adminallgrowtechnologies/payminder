from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import jwt
from passlib.context import CryptContext
import random
import string


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Security
SECRET_KEY = os.environ.get('JWT_SECRET_KEY', 'your-secret-key-change-in-production')
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7 days

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")


# Define Models
class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: EmailStr
    phone: Optional[str] = None
    full_name: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class OTPRequest(BaseModel):
    email: str

class OTPVerify(BaseModel):
    email: str
    otp: str

class OTPStore(BaseModel):
    email: str
    otp: str
    created_at: datetime
    expires_at: datetime

class Token(BaseModel):
    access_token: str
    token_type: str
    user: User

class Payment(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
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

class Receivable(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    payer_name: str
    amount: float
    due_date: str  # Format: YYYY-MM-DD
    description: str = ""
    status: str = "pending"  # pending, received
    payment_method: Optional[str] = None
    recurring: bool = False
    upi_id: Optional[str] = None
    phone_number: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    received_at: Optional[datetime] = None

class PaymentCreate(BaseModel):
    payee_name: str
    amount: float
    due_date: str
    description: str = ""
    recurring: bool = False
    upi_id: Optional[str] = None

class ReceivableCreate(BaseModel):
    payer_name: str
    amount: float
    due_date: str
    description: str = ""
    recurring: bool = False
    upi_id: Optional[str] = None
    phone_number: Optional[str] = None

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

class ReceivableUpdate(BaseModel):
    payer_name: Optional[str] = None
    amount: Optional[float] = None
    due_date: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None
    payment_method: Optional[str] = None
    recurring: Optional[bool] = None
    upi_id: Optional[str] = None
    phone_number: Optional[str] = None

class ReceivableEdit(BaseModel):
    payer_name: str
    amount: float
    due_date: str
    description: str = ""
    recurring: bool = False
    upi_id: Optional[str] = None
    phone_number: Optional[str] = None


# Helper functions
def generate_otp() -> str:
    """Generate 6-digit OTP"""
    return ''.join(random.choices(string.digits, k=6))

def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> User:
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid authentication credentials")
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired")
    except jwt.JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    user = await db.users.find_one({"id": user_id}, {"_id": 0})
    if user is None:
        raise HTTPException(status_code=401, detail="User not found")
    
    if isinstance(user['created_at'], str):
        user['created_at'] = datetime.fromisoformat(user['created_at'])
    
    return User(**user)


# Authentication Routes
@api_router.post("/auth/request-otp")
async def request_otp(request: OTPRequest):
    """Request OTP for login/signup"""
    email = request.email.lower()
    
    # Generate 6-digit OTP
    otp = generate_otp()
    
    # Store OTP in database with 5 minute expiry
    otp_doc = {
        "email": email,
        "otp": otp,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=5)).isoformat()
    }
    
    # Delete any existing OTPs for this email
    await db.otps.delete_many({"email": email})
    
    # Insert new OTP
    await db.otps.insert_one(otp_doc)
    
    # In production, send OTP via email/SMS
    # For now, log it (in production, remove this)
    logger.info(f"OTP for {email}: {otp}")
    
    return {
        "message": "OTP sent successfully",
        "email": email,
        "otp": otp  # Remove this in production!
    }

@api_router.post("/auth/verify-otp", response_model=Token)
async def verify_otp(request: OTPVerify):
    """Verify OTP and login/signup user"""
    email = request.email.lower()
    otp = request.otp
    
    # Find OTP
    otp_doc = await db.otps.find_one({"email": email, "otp": otp})
    
    if not otp_doc:
        raise HTTPException(status_code=401, detail="Invalid OTP")
    
    # Check if expired
    expires_at = datetime.fromisoformat(otp_doc['expires_at'])
    if datetime.now(timezone.utc) > expires_at:
        await db.otps.delete_one({"email": email})
        raise HTTPException(status_code=401, detail="OTP has expired")
    
    # Delete used OTP
    await db.otps.delete_one({"email": email})
    
    # Check if user exists
    user = await db.users.find_one({"email": email})
    
    if not user:
        # Create new user
        user_id = str(uuid.uuid4())
        user_dict = {
            "id": user_id,
            "email": email,
            "full_name": None,
            "phone": None,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.users.insert_one(user_dict)
        user = user_dict
    
    # Create token
    access_token = create_access_token(data={"sub": user["id"]})
    
    # Return user
    user.pop("_id", None)
    if isinstance(user['created_at'], str):
        user['created_at'] = datetime.fromisoformat(user['created_at'])
    user_obj = User(**user)
    
    return Token(access_token=access_token, token_type="bearer", user=user_obj)

@api_router.get("/auth/me", response_model=User)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user


# Payment Routes
@api_router.get("/")
async def root():
    return {"message": "Payment Tracker API"}

@api_router.post("/payments", response_model=Payment)
async def create_payment(input: PaymentCreate, current_user: User = Depends(get_current_user)):
    payment_dict = input.model_dump()
    payment_dict["user_id"] = current_user.id
    payment_obj = Payment(**payment_dict)
    
    # Convert to dict and serialize datetime to ISO string for MongoDB
    doc = payment_obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    if doc['paid_at']:
        doc['paid_at'] = doc['paid_at'].isoformat()
    
    await db.payments.insert_one(doc)
    return payment_obj

@api_router.get("/payments", response_model=List[Payment])
async def get_payments(current_user: User = Depends(get_current_user)):
    payments = await db.payments.find({"user_id": current_user.id}, {"_id": 0}).to_list(1000)
    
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
async def get_pending_payments(current_user: User = Depends(get_current_user)):
    payments = await db.payments.find(
        {"user_id": current_user.id, "status": "pending"}, 
        {"_id": 0}
    ).to_list(1000)
    
    for payment in payments:
        if isinstance(payment['created_at'], str):
            payment['created_at'] = datetime.fromisoformat(payment['created_at'])
        if payment.get('paid_at') and isinstance(payment['paid_at'], str):
            payment['paid_at'] = datetime.fromisoformat(payment['paid_at'])
    
    payments.sort(key=lambda x: x['due_date'])
    return payments

@api_router.get("/payments/overdue", response_model=List[Payment])
async def get_overdue_payments(current_user: User = Depends(get_current_user)):
    today = datetime.now(timezone.utc).date().isoformat()
    payments = await db.payments.find(
        {"user_id": current_user.id, "status": "pending", "due_date": {"$lt": today}},
        {"_id": 0}
    ).to_list(1000)
    
    for payment in payments:
        if isinstance(payment['created_at'], str):
            payment['created_at'] = datetime.fromisoformat(payment['created_at'])
        if payment.get('paid_at') and isinstance(payment['paid_at'], str):
            payment['paid_at'] = datetime.fromisoformat(payment['paid_at'])
    
    return payments

@api_router.get("/payments/{payment_id}", response_model=Payment)
async def get_payment(payment_id: str, current_user: User = Depends(get_current_user)):
    payment = await db.payments.find_one(
        {"id": payment_id, "user_id": current_user.id}, 
        {"_id": 0}
    )
    
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    
    if isinstance(payment['created_at'], str):
        payment['created_at'] = datetime.fromisoformat(payment['created_at'])
    if payment.get('paid_at') and isinstance(payment['paid_at'], str):
        payment['paid_at'] = datetime.fromisoformat(payment['paid_at'])
    
    return payment

@api_router.put("/payments/{payment_id}", response_model=Payment)
async def update_payment(
    payment_id: str, 
    update: PaymentUpdate, 
    current_user: User = Depends(get_current_user)
):
    payment = await db.payments.find_one(
        {"id": payment_id, "user_id": current_user.id}, 
        {"_id": 0}
    )
    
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
            
            next_payment_dict = {
                "user_id": current_user.id,
                "payee_name": payment['payee_name'],
                "amount": payment['amount'],
                "due_date": next_due.isoformat(),
                "description": payment['description'],
                "recurring": True,
                "upi_id": payment.get('upi_id')
            }
            next_payment = Payment(**next_payment_dict)
            doc = next_payment.model_dump()
            doc['created_at'] = doc['created_at'].isoformat()
            if doc['paid_at']:
                doc['paid_at'] = doc['paid_at'].isoformat()
            await db.payments.insert_one(doc)
        except:
            pass
    
    # Update the payment
    await db.payments.update_one(
        {"id": payment_id, "user_id": current_user.id},
        {"$set": update_data}
    )
    
    # Fetch and return updated payment
    updated_payment = await db.payments.find_one(
        {"id": payment_id, "user_id": current_user.id}, 
        {"_id": 0}
    )
    
    if isinstance(updated_payment['created_at'], str):
        updated_payment['created_at'] = datetime.fromisoformat(updated_payment['created_at'])
    if updated_payment.get('paid_at') and isinstance(updated_payment['paid_at'], str):
        updated_payment['paid_at'] = datetime.fromisoformat(updated_payment['paid_at'])
    
    return updated_payment

@api_router.put("/payments/{payment_id}/edit", response_model=Payment)
async def edit_payment(
    payment_id: str, 
    edit_data: PaymentEdit, 
    current_user: User = Depends(get_current_user)
):
    payment = await db.payments.find_one(
        {"id": payment_id, "user_id": current_user.id}, 
        {"_id": 0}
    )
    
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    
    # Update payment details
    update_data = edit_data.model_dump()
    await db.payments.update_one(
        {"id": payment_id, "user_id": current_user.id},
        {"$set": update_data}
    )
    
    # Fetch and return updated payment
    updated_payment = await db.payments.find_one(
        {"id": payment_id, "user_id": current_user.id}, 
        {"_id": 0}
    )
    
    if isinstance(updated_payment['created_at'], str):
        updated_payment['created_at'] = datetime.fromisoformat(updated_payment['created_at'])
    if updated_payment.get('paid_at') and isinstance(updated_payment['paid_at'], str):
        updated_payment['paid_at'] = datetime.fromisoformat(updated_payment['paid_at'])
    
    return updated_payment

@api_router.delete("/payments/{payment_id}")
async def delete_payment(payment_id: str, current_user: User = Depends(get_current_user)):
    result = await db.payments.delete_one(
        {"id": payment_id, "user_id": current_user.id}
    )
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Payment not found")
    
    return {"message": "Payment deleted successfully"}


# Receivables Routes
@api_router.post("/receivables", response_model=Receivable)
async def create_receivable(input: ReceivableCreate, current_user: User = Depends(get_current_user)):
    receivable_dict = input.model_dump()
    receivable_dict["user_id"] = current_user.id
    receivable_obj = Receivable(**receivable_dict)
    
    doc = receivable_obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    if doc['received_at']:
        doc['received_at'] = doc['received_at'].isoformat()
    
    await db.receivables.insert_one(doc)
    return receivable_obj

@api_router.get("/receivables", response_model=List[Receivable])
async def get_receivables(current_user: User = Depends(get_current_user)):
    receivables = await db.receivables.find({"user_id": current_user.id}, {"_id": 0}).to_list(1000)
    
    for receivable in receivables:
        if isinstance(receivable['created_at'], str):
            receivable['created_at'] = datetime.fromisoformat(receivable['created_at'])
        if receivable.get('received_at') and isinstance(receivable['received_at'], str):
            receivable['received_at'] = datetime.fromisoformat(receivable['received_at'])
    
    receivables.sort(key=lambda x: x['due_date'])
    return receivables

@api_router.put("/receivables/{receivable_id}", response_model=Receivable)
async def update_receivable(
    receivable_id: str, 
    update: ReceivableUpdate, 
    current_user: User = Depends(get_current_user)
):
    receivable = await db.receivables.find_one(
        {"id": receivable_id, "user_id": current_user.id}, 
        {"_id": 0}
    )
    
    if not receivable:
        raise HTTPException(status_code=404, detail="Receivable not found")
    
    update_data = update.model_dump(exclude_unset=True)
    
    if update_data.get('status') == 'received' and receivable.get('recurring'):
        update_data['received_at'] = datetime.now(timezone.utc).isoformat()
        
        from dateutil.relativedelta import relativedelta
        try:
            current_due = datetime.fromisoformat(receivable['due_date']).date()
            next_due = current_due + relativedelta(months=1)
            
            next_receivable_dict = {
                "user_id": current_user.id,
                "payer_name": receivable['payer_name'],
                "amount": receivable['amount'],
                "due_date": next_due.isoformat(),
                "description": receivable['description'],
                "recurring": True,
                "upi_id": receivable.get('upi_id')
            }
            next_receivable = Receivable(**next_receivable_dict)
            doc = next_receivable.model_dump()
            doc['created_at'] = doc['created_at'].isoformat()
            if doc['received_at']:
                doc['received_at'] = doc['received_at'].isoformat()
            await db.receivables.insert_one(doc)
        except:
            pass
    
    await db.receivables.update_one(
        {"id": receivable_id, "user_id": current_user.id},
        {"$set": update_data}
    )
    
    updated_receivable = await db.receivables.find_one(
        {"id": receivable_id, "user_id": current_user.id}, 
        {"_id": 0}
    )
    
    if isinstance(updated_receivable['created_at'], str):
        updated_receivable['created_at'] = datetime.fromisoformat(updated_receivable['created_at'])
    if updated_receivable.get('received_at') and isinstance(updated_receivable['received_at'], str):
        updated_receivable['received_at'] = datetime.fromisoformat(updated_receivable['received_at'])
    
    return updated_receivable

@api_router.put("/receivables/{receivable_id}/edit", response_model=Receivable)
async def edit_receivable(
    receivable_id: str, 
    edit_data: ReceivableEdit, 
    current_user: User = Depends(get_current_user)
):
    receivable = await db.receivables.find_one(
        {"id": receivable_id, "user_id": current_user.id}, 
        {"_id": 0}
    )
    
    if not receivable:
        raise HTTPException(status_code=404, detail="Receivable not found")
    
    update_data = edit_data.model_dump()
    await db.receivables.update_one(
        {"id": receivable_id, "user_id": current_user.id},
        {"$set": update_data}
    )
    
    updated_receivable = await db.receivables.find_one(
        {"id": receivable_id, "user_id": current_user.id}, 
        {"_id": 0}
    )
    
    if isinstance(updated_receivable['created_at'], str):
        updated_receivable['created_at'] = datetime.fromisoformat(updated_receivable['created_at'])
    if updated_receivable.get('received_at') and isinstance(updated_receivable['received_at'], str):
        updated_receivable['received_at'] = datetime.fromisoformat(updated_receivable['received_at'])
    
    return updated_receivable

@api_router.delete("/receivables/{receivable_id}")
async def delete_receivable(receivable_id: str, current_user: User = Depends(get_current_user)):
    result = await db.receivables.delete_one(
        {"id": receivable_id, "user_id": current_user.id}
    )
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Receivable not found")
    
    return {"message": "Receivable deleted successfully"}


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
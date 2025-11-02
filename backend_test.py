import requests
import sys
import json
from datetime import datetime, timedelta
from typing import Dict, Any

class PaymentTrackerAPITester:
    def __init__(self, base_url="https://payment-buddy-19.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []

    def log_test(self, name: str, success: bool, details: str = ""):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
        
        result = {
            "test": name,
            "status": "PASS" if success else "FAIL",
            "details": details
        }
        self.test_results.append(result)
        
        status_icon = "✅" if success else "❌"
        print(f"{status_icon} {name}: {details}")

    def run_test(self, name: str, method: str, endpoint: str, expected_status: int, data: Dict[Any, Any] = None, headers: Dict[str, str] = None) -> tuple:
        """Run a single API test"""
        url = f"{self.api_url}/{endpoint}"
        if headers is None:
            headers = {'Content-Type': 'application/json'}

        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, timeout=10)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=10)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers, timeout=10)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers, timeout=10)

            success = response.status_code == expected_status
            
            if success:
                try:
                    response_data = response.json()
                    details = f"Status: {response.status_code}"
                except:
                    response_data = {}
                    details = f"Status: {response.status_code} (No JSON response)"
            else:
                details = f"Expected {expected_status}, got {response.status_code}"
                try:
                    error_detail = response.json()
                    details += f" - {error_detail}"
                except:
                    details += f" - {response.text[:100]}"
                response_data = {}

            self.log_test(name, success, details)
            return success, response_data

        except Exception as e:
            self.log_test(name, False, f"Error: {str(e)}")
            return False, {}

    def test_api_root(self):
        """Test API root endpoint"""
        return self.run_test("API Root", "GET", "", 200)

    def test_create_payment(self, payment_data: Dict[str, Any]):
        """Test creating a payment"""
        success, response = self.run_test(
            "Create Payment",
            "POST",
            "payments",
            200,
            data=payment_data
        )
        return success, response.get('id') if success else None

    def test_get_all_payments(self):
        """Test getting all payments"""
        return self.run_test("Get All Payments", "GET", "payments", 200)

    def test_get_pending_payments(self):
        """Test getting pending payments"""
        return self.run_test("Get Pending Payments", "GET", "payments/pending", 200)

    def test_get_overdue_payments(self):
        """Test getting overdue payments"""
        return self.run_test("Get Overdue Payments", "GET", "payments/overdue", 200)

    def test_get_payment_by_id(self, payment_id: str):
        """Test getting a specific payment"""
        return self.run_test("Get Payment by ID", "GET", f"payments/{payment_id}", 200)

    def test_update_payment(self, payment_id: str, update_data: Dict[str, Any]):
        """Test updating a payment"""
        return self.run_test(
            "Update Payment",
            "PUT",
            f"payments/{payment_id}",
            200,
            data=update_data
        )

    def test_delete_payment(self, payment_id: str):
        """Test deleting a payment"""
        return self.run_test("Delete Payment", "DELETE", f"payments/{payment_id}", 200)

    def test_mark_payment_as_paid(self, payment_id: str):
        """Test marking payment as paid"""
        return self.run_test(
            "Mark Payment as Paid",
            "PUT",
            f"payments/{payment_id}",
            200,
            data={"status": "paid", "payment_method": "manual"}
        )

    def test_recurring_payment_creation(self, payment_data: Dict[str, Any]):
        """Test creating a recurring payment and marking it as paid"""
        # Create recurring payment
        success, payment_id = self.test_create_payment(payment_data)
        if not success or not payment_id:
            return False

        # Mark as paid (should create next month's payment)
        success, _ = self.test_mark_payment_as_paid(payment_id)
        if not success:
            return False

        # Check if next payment was created
        success, payments_response = self.test_get_all_payments()
        if success and payments_response:
            recurring_payments = [p for p in payments_response if p.get('recurring') and p['id'] != payment_id]
            if recurring_payments:
                self.log_test("Recurring Payment Auto-Creation", True, "Next month payment created")
                return True
            else:
                self.log_test("Recurring Payment Auto-Creation", False, "Next month payment not created")
                return False
        return False

    def test_form_validation(self):
        """Test form validation with invalid data"""
        # Test missing required fields
        invalid_data = {
            "amount": 100.0,
            "due_date": "2024-12-31"
            # Missing payee_name
        }
        
        success, _ = self.run_test(
            "Form Validation - Missing Payee",
            "POST",
            "payments",
            422,  # Validation error
            data=invalid_data
        )
        return success

    def run_comprehensive_tests(self):
        """Run all tests in sequence"""
        print("🚀 Starting Payment Tracker API Tests...")
        print("=" * 50)

        # Test 1: API Root
        self.test_api_root()

        # Test 2: Create test payments
        today = datetime.now().date()
        tomorrow = today + timedelta(days=1)
        yesterday = today - timedelta(days=1)

        test_payments = [
            {
                "payee_name": "Electricity Board",
                "amount": 1500.0,
                "due_date": tomorrow.isoformat(),
                "description": "Monthly electricity bill",
                "recurring": False,
                "upi_id": "electricity@upi"
            },
            {
                "payee_name": "Internet Provider",
                "amount": 999.0,
                "due_date": today.isoformat(),
                "description": "Broadband bill",
                "recurring": True,
                "upi_id": "internet@upi"
            },
            {
                "payee_name": "Rent",
                "amount": 25000.0,
                "due_date": yesterday.isoformat(),
                "description": "Monthly rent payment",
                "recurring": True,
                "upi_id": "landlord@upi"
            }
        ]

        payment_ids = []
        for i, payment_data in enumerate(test_payments):
            success, payment_id = self.test_create_payment(payment_data)
            if payment_id:
                payment_ids.append(payment_id)

        # Test 3: Get all payments
        self.test_get_all_payments()

        # Test 4: Get pending payments
        self.test_get_pending_payments()

        # Test 5: Get overdue payments
        self.test_get_overdue_payments()

        # Test 6: Get specific payment
        if payment_ids:
            self.test_get_payment_by_id(payment_ids[0])

        # Test 7: Update payment
        if payment_ids:
            update_data = {
                "description": "Updated description",
                "amount": 1600.0
            }
            self.test_update_payment(payment_ids[0], update_data)

        # Test 8: Mark payment as paid
        if len(payment_ids) > 1:
            self.test_mark_payment_as_paid(payment_ids[1])

        # Test 9: Test recurring payment functionality
        recurring_payment = {
            "payee_name": "Test Recurring",
            "amount": 500.0,
            "due_date": today.isoformat(),
            "description": "Test recurring payment",
            "recurring": True,
            "upi_id": "test@upi"
        }
        self.test_recurring_payment_creation(recurring_payment)

        # Test 10: Form validation
        self.test_form_validation()

        # Test 11: Delete payments (cleanup)
        for payment_id in payment_ids:
            self.test_delete_payment(payment_id)

        # Test 12: Test 404 for non-existent payment
        self.run_test("Get Non-existent Payment", "GET", "payments/non-existent-id", 404)

        print("\n" + "=" * 50)
        print(f"📊 Test Summary: {self.tests_passed}/{self.tests_run} tests passed")
        
        if self.tests_passed == self.tests_run:
            print("🎉 All tests passed!")
            return True
        else:
            print("⚠️  Some tests failed. Check the details above.")
            return False

def main():
    tester = PaymentTrackerAPITester()
    success = tester.run_comprehensive_tests()
    
    # Save detailed results
    with open('/app/backend_test_results.json', 'w') as f:
        json.dump({
            'summary': f"{tester.tests_passed}/{tester.tests_run} tests passed",
            'success': success,
            'results': tester.test_results
        }, f, indent=2)
    
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())
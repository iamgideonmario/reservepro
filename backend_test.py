#!/usr/bin/env python3

import requests
import sys
import json
from datetime import datetime, timedelta
from typing import Dict, Any

class CalendlyAPITester:
    def __init__(self, base_url="https://reserve-pro-27.preview.emergentagent.com/api"):
        self.base_url = base_url
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []
        self.created_host_id = None
        self.created_booking_id = None

    def log_test(self, name: str, success: bool, details: str = ""):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
        
        result = {
            "test": name,
            "success": success,
            "details": details,
            "timestamp": datetime.now().isoformat()
        }
        self.test_results.append(result)
        
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status} - {name}")
        if details:
            print(f"    {details}")

    def run_test(self, name: str, method: str, endpoint: str, expected_status: int, data: Dict = None, headers: Dict = None) -> tuple:
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint}"
        default_headers = {'Content-Type': 'application/json'}
        if headers:
            default_headers.update(headers)

        try:
            if method == 'GET':
                response = requests.get(url, headers=default_headers, timeout=10)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=default_headers, timeout=10)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=default_headers, timeout=10)
            elif method == 'DELETE':
                response = requests.delete(url, headers=default_headers, timeout=10)

            success = response.status_code == expected_status
            response_data = {}
            
            try:
                response_data = response.json()
            except:
                response_data = {"raw_response": response.text}

            details = f"Status: {response.status_code} (expected {expected_status})"
            if not success:
                details += f", Response: {response.text[:200]}"

            self.log_test(name, success, details)
            return success, response_data

        except Exception as e:
            self.log_test(name, False, f"Error: {str(e)}")
            return False, {}

    def test_root_endpoint(self):
        """Test root API endpoint"""
        return self.run_test("Root API Endpoint", "GET", "", 200)

    def test_create_host(self):
        """Test host creation"""
        test_data = {
            "name": "Test Host",
            "email": "test@example.com",
            "slug": "test-host-123",
            "bio": "Test bio for automated testing"
        }
        
        success, response = self.run_test("Create Host", "POST", "hosts", 200, test_data)
        if success and 'id' in response:
            self.created_host_id = response['id']
            self.log_test("Host ID Captured", True, f"Host ID: {self.created_host_id}")
        return success, response

    def test_get_hosts(self):
        """Test getting all hosts"""
        return self.run_test("Get All Hosts", "GET", "hosts", 200)

    def test_get_host_by_id(self):
        """Test getting host by ID"""
        if not self.created_host_id:
            self.log_test("Get Host by ID", False, "No host ID available")
            return False, {}
        
        return self.run_test("Get Host by ID", "GET", f"hosts/{self.created_host_id}", 200)

    def test_get_host_by_slug(self):
        """Test getting host by slug"""
        return self.run_test("Get Host by Slug", "GET", "hosts/slug/test-host-123", 200)

    def test_update_availability(self):
        """Test updating host availability"""
        if not self.created_host_id:
            self.log_test("Update Availability", False, "No host ID available")
            return False, {}

        availability_data = {
            "availability": [
                {"day_of_week": 0, "start_time": "09:00", "end_time": "17:00"},  # Monday
                {"day_of_week": 1, "start_time": "09:00", "end_time": "17:00"},  # Tuesday
                {"day_of_week": 2, "start_time": "09:00", "end_time": "17:00"},  # Wednesday
                {"day_of_week": 3, "start_time": "09:00", "end_time": "17:00"},  # Thursday
                {"day_of_week": 4, "start_time": "09:00", "end_time": "17:00"},  # Friday
            ]
        }
        
        return self.run_test("Update Host Availability", "PUT", f"hosts/{self.created_host_id}/availability", 200, availability_data)

    def test_get_available_slots(self):
        """Test getting available slots for a date"""
        if not self.created_host_id:
            self.log_test("Get Available Slots", False, "No host ID available")
            return False, {}

        # Get next Monday's date
        today = datetime.now()
        days_ahead = 0 - today.weekday()  # Monday is 0
        if days_ahead <= 0:  # Target day already happened this week
            days_ahead += 7
        next_monday = today + timedelta(days_ahead)
        date_str = next_monday.strftime('%Y-%m-%d')
        
        return self.run_test("Get Available Slots", "GET", f"hosts/{self.created_host_id}/available-slots?date={date_str}", 200)

    def test_create_booking(self):
        """Test creating a booking"""
        if not self.created_host_id:
            self.log_test("Create Booking", False, "No host ID available")
            return False, {}

        # Get next Monday's date
        today = datetime.now()
        days_ahead = 0 - today.weekday()  # Monday is 0
        if days_ahead <= 0:  # Target day already happened this week
            days_ahead += 7
        next_monday = today + timedelta(days_ahead)
        date_str = next_monday.strftime('%Y-%m-%d')

        booking_data = {
            "host_id": self.created_host_id,
            "guest_name": "Test Guest",
            "guest_email": "guest@example.com",
            "date": date_str,
            "start_time": "10:00",
            "duration": 30,
            "notes": "Test booking for automated testing"
        }
        
        success, response = self.run_test("Create Booking", "POST", "bookings", 200, booking_data)
        if success and 'id' in response:
            self.created_booking_id = response['id']
            self.log_test("Booking ID Captured", True, f"Booking ID: {self.created_booking_id}")
        return success, response

    def test_get_host_bookings(self):
        """Test getting bookings for a host"""
        if not self.created_host_id:
            self.log_test("Get Host Bookings", False, "No host ID available")
            return False, {}
        
        return self.run_test("Get Host Bookings", "GET", f"bookings/host/{self.created_host_id}", 200)

    def test_get_booking_by_id(self):
        """Test getting booking by ID"""
        if not self.created_booking_id:
            self.log_test("Get Booking by ID", False, "No booking ID available")
            return False, {}
        
        return self.run_test("Get Booking by ID", "GET", f"bookings/{self.created_booking_id}", 200)

    def test_cancel_booking(self):
        """Test cancelling a booking"""
        if not self.created_booking_id:
            self.log_test("Cancel Booking", False, "No booking ID available")
            return False, {}
        
        return self.run_test("Cancel Booking", "PUT", f"bookings/{self.created_booking_id}/cancel", 200)

    def test_get_mock_emails(self):
        """Test getting mock emails"""
        return self.run_test("Get Mock Emails", "GET", "mock-emails", 200)

    def test_duplicate_slug_error(self):
        """Test that duplicate slug returns error"""
        test_data = {
            "name": "Another Host",
            "email": "another@example.com",
            "slug": "test-host-123",  # Same slug as before
        }
        
        return self.run_test("Duplicate Slug Error", "POST", "hosts", 400, test_data)

    def test_invalid_host_id_error(self):
        """Test that invalid host ID returns 404"""
        return self.run_test("Invalid Host ID Error", "GET", "hosts/invalid-id-123", 404)

    def cleanup(self):
        """Clean up created test data"""
        if self.created_host_id:
            success, _ = self.run_test("Cleanup - Delete Host", "DELETE", f"hosts/{self.created_host_id}", 200)
            if success:
                print("✅ Cleanup completed successfully")
            else:
                print("⚠️  Cleanup failed - manual cleanup may be needed")

    def run_all_tests(self):
        """Run all tests in sequence"""
        print("🚀 Starting Calendly API Tests")
        print("=" * 50)
        
        # Basic API tests
        self.test_root_endpoint()
        
        # Host management tests
        self.test_create_host()
        self.test_get_hosts()
        self.test_get_host_by_id()
        self.test_get_host_by_slug()
        
        # Availability tests
        self.test_update_availability()
        self.test_get_available_slots()
        
        # Booking tests
        self.test_create_booking()
        self.test_get_host_bookings()
        self.test_get_booking_by_id()
        self.test_cancel_booking()
        
        # Mock email test
        self.test_get_mock_emails()
        
        # Error handling tests
        self.test_duplicate_slug_error()
        self.test_invalid_host_id_error()
        
        # Cleanup
        self.cleanup()
        
        # Print summary
        print("\n" + "=" * 50)
        print(f"📊 Test Summary: {self.tests_passed}/{self.tests_run} tests passed")
        
        if self.tests_passed == self.tests_run:
            print("🎉 All tests passed!")
            return 0
        else:
            print(f"❌ {self.tests_run - self.tests_passed} tests failed")
            return 1

    def get_test_report(self):
        """Get detailed test report"""
        return {
            "summary": {
                "total_tests": self.tests_run,
                "passed_tests": self.tests_passed,
                "failed_tests": self.tests_run - self.tests_passed,
                "success_rate": f"{(self.tests_passed/self.tests_run*100):.1f}%" if self.tests_run > 0 else "0%"
            },
            "test_results": self.test_results,
            "timestamp": datetime.now().isoformat()
        }

def main():
    tester = CalendlyAPITester()
    exit_code = tester.run_all_tests()
    
    # Save detailed report
    report = tester.get_test_report()
    with open('/app/test_reports/backend_api_test_report.json', 'w') as f:
        json.dump(report, f, indent=2)
    
    print(f"\n📄 Detailed report saved to: /app/test_reports/backend_api_test_report.json")
    return exit_code

if __name__ == "__main__":
    sys.exit(main())
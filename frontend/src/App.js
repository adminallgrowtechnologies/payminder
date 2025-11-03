import { useState, useEffect } from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import axios from "axios";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { format } from "date-fns";
import { CalendarIcon, Bell, Trash2, Check, ExternalLink, Plus, Edit, Clock, LogOut, User } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AuthProvider, useAuth } from "./AuthContext";
import Auth from "./Auth";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const Dashboard = () => {
  const { user, logout, getAuthHeader } = useAuth();
  const [payments, setPayments] = useState([]);
  const [overdueCount, setOverdueCount] = useState(0);
  const [overduePayments, setOverduePayments] = useState([]);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notificationPermission, setNotificationPermission] = useState("default");
  const [snoozedPayments, setSnoozedPayments] = useState(() => {
    const saved = localStorage.getItem("snoozedPayments");
    return saved ? JSON.parse(saved) : {};
  });
  const [activeTab, setActiveTab] = useState("this-month");

  // Form state
  const [payeeName, setPayeeName] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState(null);
  const [description, setDescription] = useState("");
  const [recurring, setRecurring] = useState(false);
  const [upiId, setUpiId] = useState("");

  useEffect(() => {
    fetchPayments();
    requestNotificationPermission();
    
    // Check for overdue payments every minute
    const interval = setInterval(() => {
      checkAndNotifyOverdue();
    }, 60000);
    
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    // Check notifications when payments change
    checkAndNotifyOverdue();
  }, [payments]);

  const requestNotificationPermission = async () => {
    if ("Notification" in window) {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
    }
  };

  const playNotificationSound = () => {
    // Create a beep sound using Web Audio API
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillator.frequency.value = 800;
    oscillator.type = "sine";
    
    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.5);
  };

  const checkAndNotifyOverdue = () => {
    if (payments.length === 0) return;
    
    const today = new Date().toISOString().split('T')[0];
    const overdue = payments.filter(
      p => p.status === 'pending' && p.due_date < today
    );
    
    overdue.forEach(payment => {
      const snoozedUntil = snoozedPayments[payment.id];
      const now = new Date().getTime();
      
      // Skip if snoozed and snooze time hasn't passed
      if (snoozedUntil && now < snoozedUntil) {
        return;
      }
      
      // Show notification
      if (notificationPermission === "granted") {
        playNotificationSound();
        const notification = new Notification("Payment Overdue!", {
          body: `${payment.payee_name}: ₹${payment.amount} was due on ${formatDate(payment.due_date)}`,
          icon: "/favicon.ico",
          tag: payment.id,
          requireInteraction: true
        });
        
        notification.onclick = () => {
          window.focus();
          notification.close();
        };
      }
    });
  };

  const handleSnooze = (paymentId, minutes) => {
    const snoozeUntil = new Date().getTime() + (minutes * 60 * 1000);
    const newSnoozed = { ...snoozedPayments, [paymentId]: snoozeUntil };
    setSnoozedPayments(newSnoozed);
    localStorage.setItem("snoozedPayments", JSON.stringify(newSnoozed));
    toast.success(`Notification snoozed for ${minutes} minutes`);
  };

  const fetchPayments = async () => {
    try {
      const response = await axios.get(`${API}/payments`, {
        headers: getAuthHeader()
      });
      setPayments(response.data);
      
      // Calculate overdue count and list
      const today = new Date().toISOString().split('T')[0];
      const overdue = response.data.filter(
        p => p.status === 'pending' && p.due_date < today
      );
      setOverdueCount(overdue.length);
      setOverduePayments(overdue);
      setLoading(false);
    } catch (error) {
      console.error("Error fetching payments:", error);
      toast.error("Failed to load payments");
      setLoading(false);
    }
  };

  const handleAddPayment = async (e) => {
    e.preventDefault();
    
    if (!payeeName || !amount || !dueDate) {
      toast.error("Please fill all required fields");
      return;
    }

    try {
      await axios.post(`${API}/payments`, {
        payee_name: payeeName,
        amount: parseFloat(amount),
        due_date: format(dueDate, "yyyy-MM-dd"),
        description,
        recurring,
        upi_id: upiId || null
      }, {
        headers: getAuthHeader()
      });
      
      toast.success("Payment added successfully");
      setIsAddDialogOpen(false);
      resetForm();
      fetchPayments();
    } catch (error) {
      console.error("Error adding payment:", error);
      toast.error("Failed to add payment");
    }
  };

  const resetForm = () => {
    setPayeeName("");
    setAmount("");
    setDueDate(null);
    setDescription("");
    setRecurring(false);
    setUpiId("");
  };

  const handleEditClick = (payment) => {
    setEditingPayment(payment);
    setPayeeName(payment.payee_name);
    setAmount(payment.amount.toString());
    setDueDate(new Date(payment.due_date));
    setDescription(payment.description || "");
    setRecurring(payment.recurring);
    setUpiId(payment.upi_id || "");
    setIsEditDialogOpen(true);
  };

  const handleEditPayment = async (e) => {
    e.preventDefault();
    
    if (!payeeName || !amount || !dueDate) {
      toast.error("Please fill all required fields");
      return;
    }

    try {
      await axios.put(`${API}/payments/${editingPayment.id}/edit`, {
        payee_name: payeeName,
        amount: parseFloat(amount),
        due_date: format(dueDate, "yyyy-MM-dd"),
        description,
        recurring,
        upi_id: upiId || null
      }, {
        headers: getAuthHeader()
      });
      
      toast.success("Payment updated successfully");
      setIsEditDialogOpen(false);
      setEditingPayment(null);
      resetForm();
      fetchPayments();
    } catch (error) {
      console.error("Error updating payment:", error);
      toast.error("Failed to update payment");
    }
  };

  const handleMarkAsPaid = async (paymentId, paymentMethod) => {
    try {
      await axios.put(`${API}/payments/${paymentId}`, {
        status: "paid",
        payment_method: paymentMethod
      }, {
        headers: getAuthHeader()
      });
      
      toast.success("Payment marked as paid");
      fetchPayments();
    } catch (error) {
      console.error("Error updating payment:", error);
      toast.error("Failed to update payment");
    }
  };

  const handleDeletePayment = async (paymentId) => {
    try {
      await axios.delete(`${API}/payments/${paymentId}`, {
        headers: getAuthHeader()
      });
      toast.success("Payment deleted");
      fetchPayments();
    } catch (error) {
      console.error("Error deleting payment:", error);
      toast.error("Failed to delete payment");
    }
  };

  const generateUpiLink = (payment, app) => {
    const upi = payment.upi_id || "merchant@upi";
    const amount = payment.amount;
    const name = payment.payee_name;
    
    // UPI deep link format
    const upiString = `upi://pay?pa=${upi}&pn=${encodeURIComponent(name)}&am=${amount}&cu=INR`;
    
    // App-specific deep links
    const appLinks = {
      gpay: `tez://upi/pay?pa=${upi}&pn=${encodeURIComponent(name)}&am=${amount}&cu=INR`,
      phonepe: `phonepe://pay?pa=${upi}&pn=${encodeURIComponent(name)}&am=${amount}&cu=INR`,
      paytm: `paytmmp://pay?pa=${upi}&pn=${encodeURIComponent(name)}&am=${amount}&cu=INR`
    };
    
    return appLinks[app] || upiString;
  };

  const getStatusBadge = (payment) => {
    const today = new Date().toISOString().split('T')[0];
    
    if (payment.status === "paid") {
      return <Badge className="bg-emerald-500 hover:bg-emerald-600" data-testid="status-paid">Paid</Badge>;
    }
    
    if (payment.due_date < today) {
      return <Badge variant="destructive" data-testid="status-overdue">Overdue</Badge>;
    }
    
    if (payment.due_date === today) {
      return <Badge className="bg-amber-500 hover:bg-amber-600" data-testid="status-due-today">Due Today</Badge>;
    }
    
    return <Badge variant="secondary" data-testid="status-pending">Pending</Badge>;
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return format(date, "MMM dd, yyyy");
  };

  const getFilteredPayments = () => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    const nextMonth = currentMonth === 11 ? 0 : currentMonth + 1;
    const nextYear = currentMonth === 11 ? currentYear + 1 : currentYear;

    if (activeTab === "paid") {
      return payments.filter(p => p.status === "paid");
    }

    // Filter out paid payments for other tabs
    const pendingPayments = payments.filter(p => p.status === "pending");

    if (activeTab === "this-month") {
      return pendingPayments.filter(p => {
        const paymentDate = new Date(p.due_date);
        return paymentDate.getMonth() === currentMonth && paymentDate.getFullYear() === currentYear;
      });
    }

    if (activeTab === "next-month") {
      return pendingPayments.filter(p => {
        const paymentDate = new Date(p.due_date);
        return paymentDate.getMonth() === nextMonth && paymentDate.getFullYear() === nextYear;
      });
    }

    return pendingPayments;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-cyan-50">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-lg flex items-center justify-center">
                <Bell className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900" data-testid="app-title">PaymentBuddy</h1>
                <p className="text-sm text-gray-600">Track & manage your payments</p>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              {/* User Profile Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="relative h-8 w-8 rounded-full"
                    data-testid="user-profile-btn"
                  >
                    <User className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56" align="end" forceMount>
                  <div className="flex items-center justify-start gap-2 p-2">
                    <div className="flex flex-col space-y-1 leading-none">
                      <p className="font-medium">{user?.email}</p>
                      <p className="w-[200px] truncate text-sm text-muted-foreground">
                        {user?.name || 'User'}
                      </p>
                    </div>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={logout}
                    className="text-red-600 focus:text-red-600"
                    data-testid="logout-btn"
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    <span>Log out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {overdueCount > 0 && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button 
                      className="relative p-2 hover:bg-gray-100 rounded-full transition-colors"
                      data-testid="notification-bell-btn"
                    >
                      <Bell className="w-6 h-6 text-red-600" />
                      <span className="absolute -top-1 -right-1 bg-red-600 text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center animate-pulse">
                        {overdueCount}
                      </span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-80" align="end" data-testid="notification-popup">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-lg">Overdue Payments</h3>
                        <Badge variant="destructive">{overdueCount}</Badge>
                      </div>
                      
                      <ScrollArea className="h-[300px] pr-4">
                        <div className="space-y-3">
                          {overduePayments.map((payment) => (
                            <div 
                              key={payment.id} 
                              className="p-3 bg-red-50 rounded-lg border border-red-200"
                              data-testid="notification-item"
                            >
                              <div className="flex justify-between items-start mb-2">
                                <div className="flex-1">
                                  <h4 className="font-medium text-gray-900">{payment.payee_name}</h4>
                                  <p className="text-sm text-gray-600">₹{payment.amount.toFixed(2)}</p>
                                  <p className="text-xs text-red-600 mt-1">
                                    Due: {formatDate(payment.due_date)}
                                  </p>
                                </div>
                              </div>
                              
                              <div className="flex gap-2 mt-2">
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button 
                                      size="sm" 
                                      variant="outline"
                                      className="flex-1"
                                      data-testid="snooze-btn"
                                    >
                                      <Clock className="w-3 h-3 mr-1" />
                                      Snooze
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent>
                                    <DropdownMenuItem onClick={() => handleSnooze(payment.id, 15)}>
                                      15 minutes
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => handleSnooze(payment.id, 30)}>
                                      30 minutes
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => handleSnooze(payment.id, 60)}>
                                      1 hour
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => handleSnooze(payment.id, 180)}>
                                      3 hours
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                                
                                <Button
                                  size="sm"
                                  variant="default"
                                  className="flex-1 bg-emerald-500 hover:bg-emerald-600"
                                  onClick={() => handleMarkAsPaid(payment.id, 'manual')}
                                  data-testid="quick-mark-paid"
                                >
                                  <Check className="w-3 h-3 mr-1" />
                                  Pay
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </ScrollArea>
                      
                      {notificationPermission !== "granted" && (
                        <div className="pt-3 border-t">
                          <Button 
                            size="sm" 
                            variant="outline" 
                            className="w-full"
                            onClick={requestNotificationPermission}
                          >
                            <Bell className="w-3 h-3 mr-2" />
                            Enable Sound Alerts
                          </Button>
                        </div>
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              )}
              
              <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                <DialogTrigger asChild>
                  <Button 
                    className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600 whitespace-nowrap" 
                    data-testid="add-payment-btn"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    <span>Add Payment</span>
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto" data-testid="add-payment-dialog">
                  <DialogHeader>
                    <DialogTitle>Add New Payment</DialogTitle>
                    <DialogDescription>
                      Add a payment to track and get reminders until it's paid.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleAddPayment} className="space-y-4 mt-4">
                    <div className="space-y-2">
                      <Label htmlFor="payeeName">Payee Name *</Label>
                      <Input
                        id="payeeName"
                        data-testid="input-payee-name"
                        value={payeeName}
                        onChange={(e) => setPayeeName(e.target.value)}
                        placeholder="e.g., Electricity Board"
                        required
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="amount">Amount (₹) *</Label>
                      <Input
                        id="amount"
                        type="number"
                        step="0.01"
                        data-testid="input-amount"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="0.00"
                        required
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label>Due Date *</Label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            className="w-full justify-start text-left font-normal"
                            data-testid="due-date-picker"
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {dueDate ? format(dueDate, "PPP") : "Pick a date"}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0">
                          <Calendar
                            mode="single"
                            selected={dueDate}
                            onSelect={setDueDate}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="description">Description (Optional)</Label>
                      <Textarea
                        id="description"
                        data-testid="input-description"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Add notes about this payment"
                        rows={3}
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="upiId">UPI ID (Optional)</Label>
                      <Input
                        id="upiId"
                        data-testid="input-upi-id"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder="merchant@upi"
                      />
                    </div>
                    
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                      <div className="space-y-0.5">
                        <Label htmlFor="recurring">Recurring Monthly Payment</Label>
                        <p className="text-sm text-gray-500">Auto-create for next month when paid</p>
                      </div>
                      <Switch
                        id="recurring"
                        data-testid="switch-recurring"
                        checked={recurring}
                        onCheckedChange={setRecurring}
                      />
                    </div>
                    
                    <div className="flex gap-3 pt-4">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsAddDialogOpen(false)}
                        className="flex-1"
                        data-testid="btn-cancel"
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        className="flex-1 bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600"
                        data-testid="btn-submit-payment"
                      >
                        Add Payment
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>

              {/* Edit Payment Dialog */}
              <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
                <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto" data-testid="edit-payment-dialog">
                  <DialogHeader>
                    <DialogTitle>Edit Payment</DialogTitle>
                    <DialogDescription>
                      Update payment details.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleEditPayment} className="space-y-4 mt-4">
                    <div className="space-y-2">
                      <Label htmlFor="edit-payeeName">Payee Name *</Label>
                      <Input
                        id="edit-payeeName"
                        data-testid="edit-input-payee-name"
                        value={payeeName}
                        onChange={(e) => setPayeeName(e.target.value)}
                        placeholder="e.g., Electricity Board"
                        required
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="edit-amount">Amount (₹) *</Label>
                      <Input
                        id="edit-amount"
                        type="number"
                        step="0.01"
                        data-testid="edit-input-amount"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        placeholder="0.00"
                        required
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label>Due Date *</Label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            className="w-full justify-start text-left font-normal"
                            data-testid="edit-due-date-picker"
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {dueDate ? format(dueDate, "PPP") : "Pick a date"}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0">
                          <Calendar
                            mode="single"
                            selected={dueDate}
                            onSelect={setDueDate}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="edit-description">Description (Optional)</Label>
                      <Textarea
                        id="edit-description"
                        data-testid="edit-input-description"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Add notes about this payment"
                        rows={3}
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="edit-upiId">UPI ID (Optional)</Label>
                      <Input
                        id="edit-upiId"
                        data-testid="edit-input-upi-id"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder="merchant@upi"
                      />
                    </div>
                    
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                      <div className="space-y-0.5">
                        <Label htmlFor="edit-recurring">Recurring Monthly Payment</Label>
                        <p className="text-sm text-gray-500">Auto-create for next month when paid</p>
                      </div>
                      <Switch
                        id="edit-recurring"
                        data-testid="edit-switch-recurring"
                        checked={recurring}
                        onCheckedChange={setRecurring}
                      />
                    </div>
                    
                    <div className="flex gap-3 pt-4">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setIsEditDialogOpen(false);
                          setEditingPayment(null);
                          resetForm();
                        }}
                        className="flex-1"
                        data-testid="edit-btn-cancel"
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        className="flex-1 bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600"
                        data-testid="edit-btn-submit"
                      >
                        Update Payment
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-3 mb-6">
            <TabsTrigger value="this-month" data-testid="tab-this-month">This Month</TabsTrigger>
            <TabsTrigger value="next-month" data-testid="tab-next-month">Next Month</TabsTrigger>
            <TabsTrigger value="paid" data-testid="tab-paid">Paid History</TabsTrigger>
          </TabsList>

          <TabsContent value={activeTab}>
            {loading ? (
              <div className="text-center py-12">
                <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-blue-500 border-r-transparent"></div>
                <p className="mt-4 text-gray-600">Loading payments...</p>
              </div>
            ) : getFilteredPayments().length === 0 ? (
              <Card className="text-center py-12">
                <CardContent>
                  <Bell className="w-16 h-16 mx-auto text-gray-400 mb-4" />
                  <h3 className="text-xl font-semibold text-gray-900 mb-2">
                    {activeTab === "paid" ? "No Payment History" : "No Payments Yet"}
                  </h3>
                  <p className="text-gray-600 mb-6">
                    {activeTab === "paid" 
                      ? "You haven't marked any payments as paid yet."
                      : "Start tracking your monthly payments and never miss a due date!"}
                  </p>
                  {activeTab !== "paid" && (
                    <Button
                      onClick={() => setIsAddDialogOpen(true)}
                      className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600"
                      data-testid="empty-state-add-btn"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Add Your First Payment
                    </Button>
                  )}
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-3">
                {getFilteredPayments().map((payment) => (
                  <Card key={payment.id} className="hover:shadow-md transition-shadow" data-testid="payment-card">
                    <CardHeader className="pb-2 pt-4">
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <CardTitle className="text-lg" data-testid="payment-payee-name">{payment.payee_name}</CardTitle>
                            {getStatusBadge(payment)}
                            {payment.recurring && (
                              <Badge variant="outline" className="text-xs text-blue-600 border-blue-600" data-testid="recurring-badge">
                                Recurring
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-4">
                            <span className="text-xl font-bold text-gray-900" data-testid="payment-amount">₹{payment.amount.toFixed(2)}</span>
                            <span className="text-xs text-gray-600">Due: {formatDate(payment.due_date)}</span>
                          </div>
                          {payment.description && (
                            <p className="text-xs text-gray-600 mt-1" data-testid="payment-description">{payment.description}</p>
                          )}
                        </div>
                        
                        <div className="flex gap-2">
                          {payment.status === "pending" && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => handleEditClick(payment)}
                              data-testid="btn-edit-payment"
                            >
                              <Edit className="w-3.5 h-3.5 text-blue-600" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => handleDeletePayment(payment.id)}
                            data-testid="btn-delete-payment"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-red-600" />
                          </Button>
                        </div>
                      </div>
                    </CardHeader>
                    
                    <CardContent className="pt-2 pb-3">
                      {payment.status === "pending" ? (
                        <div className="flex flex-wrap gap-2">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                size="sm"
                                className="bg-gradient-to-r from-emerald-500 to-green-500 hover:from-emerald-600 hover:to-green-600 h-8"
                                data-testid="btn-pay-now"
                              >
                                <ExternalLink className="w-3 h-3 mr-1" />
                                Pay Now
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent>
                              <DropdownMenuItem
                                onClick={() => {
                                  window.open(generateUpiLink(payment, 'gpay'), '_blank');
                                  setTimeout(() => handleMarkAsPaid(payment.id, 'gpay'), 1000);
                                }}
                                data-testid="pay-gpay"
                              >
                                Pay with GPay
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => {
                                  window.open(generateUpiLink(payment, 'phonepe'), '_blank');
                                  setTimeout(() => handleMarkAsPaid(payment.id, 'phonepe'), 1000);
                                }}
                                data-testid="pay-phonepe"
                              >
                                Pay with PhonePe
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => {
                                  window.open(generateUpiLink(payment, 'paytm'), '_blank');
                                  setTimeout(() => handleMarkAsPaid(payment.id, 'paytm'), 1000);
                                }}
                                data-testid="pay-paytm"
                              >
                                Pay with Paytm
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                          
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8"
                            onClick={() => handleMarkAsPaid(payment.id, 'manual')}
                            data-testid="btn-mark-paid"
                          >
                            <Check className="w-3 h-3 mr-1" />
                            Mark as Paid
                          </Button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-emerald-600 text-sm" data-testid="payment-paid-info">
                          <Check className="w-4 h-4" />
                          <span className="font-medium">Paid via {payment.payment_method}</span>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Auth />} />
            <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}

// Protected Route Component
const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-blue-500 border-r-transparent"></div>
      </div>
    );
  }
  
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  
  return children;
};

export default App;
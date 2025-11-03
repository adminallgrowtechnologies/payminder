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
import { CalendarIcon, Bell, Trash2, Check, ExternalLink, Plus, Edit, Clock, LogOut, User, DollarSign, TrendingUp, TrendingDown, Menu } from "lucide-react";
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
import PaymentCard from "./components/PaymentCard";
import ReceivableCard from "./components/ReceivableCard";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const Dashboard = () => {
  const { user, logout, getAuthHeader } = useAuth();
  const [payments, setPayments] = useState([]);
  const [receivables, setReceivables] = useState([]);
  const [overdueCount, setOverdueCount] = useState(0);
  const [overduePayments, setOverduePayments] = useState([]);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const [editingReceivable, setEditingReceivable] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notificationPermission, setNotificationPermission] = useState("default");
  const [snoozedPayments, setSnoozedPayments] = useState(() => {
    const saved = localStorage.getItem("snoozedPayments");
    return saved ? JSON.parse(saved) : {};
  });
  const [viewMode, setViewMode] = useState("payables"); // "payables" or "receivables"

  // Form state
  const [payeeName, setPayeeName] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState(null);
  const [description, setDescription] = useState("");
  const [recurring, setRecurring] = useState(false);
  const [upiId, setUpiId] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");

  useEffect(() => {
    fetchPayments();
    fetchReceivables();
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

  const fetchReceivables = async () => {
    try {
      const response = await axios.get(`${API}/receivables`, {
        headers: getAuthHeader()
      });
      setReceivables(response.data);
    } catch (error) {
      console.error("Error fetching receivables:", error);
    }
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
    setPhoneNumber("");
  };

  const handleEditClick = (payment) => {
    setEditingPayment(payment);
    setEditingReceivable(null);
    setPayeeName(payment.payee_name);
    setAmount(payment.amount.toString());
    setDueDate(new Date(payment.due_date));
    setDescription(payment.description || "");
    setRecurring(payment.recurring);
    setUpiId(payment.upi_id || "");
    setIsEditDialogOpen(true);
  };

  const handleEditReceivableClick = (receivable) => {
    setEditingReceivable(receivable);
    setEditingPayment(null);
    setPayeeName(receivable.payer_name);
    setAmount(receivable.amount.toString());
    setDueDate(new Date(receivable.due_date));
    setDescription(receivable.description || "");
    setRecurring(receivable.recurring);
    setUpiId(receivable.upi_id || "");
    setPhoneNumber(receivable.phone_number || "");
    setIsEditDialogOpen(true);
  };

  const handleAddItem = async (e) => {
    e.preventDefault();
    
    if (!payeeName || !amount || !dueDate) {
      toast.error("Please fill all required fields");
      return;
    }

    try {
      const endpoint = viewMode === "payables" ? "payments" : "receivables";
      const data = {
        [viewMode === "payables" ? "payee_name" : "payer_name"]: payeeName,
        amount: parseFloat(amount),
        due_date: format(dueDate, "yyyy-MM-dd"),
        description,
        recurring,
        upi_id: upiId || null
      };

      // Add phone_number only for receivables
      if (viewMode === "receivables") {
        data.phone_number = phoneNumber || null;
      }

      await axios.post(`${API}/${endpoint}`, data, {
        headers: getAuthHeader()
      });
      
      toast.success(`${viewMode === "payables" ? "Payment" : "Receivable"} added successfully`);
      setIsAddDialogOpen(false);
      resetForm();
      if (viewMode === "payables") {
        fetchPayments();
      } else {
        fetchReceivables();
      }
    } catch (error) {
      console.error("Error adding item:", error);
      toast.error("Failed to add item");
    }
  };

  const handleEditPayment = async (e) => {
    e.preventDefault();
    
    if (!payeeName || !amount || !dueDate) {
      toast.error("Please fill all required fields");
      return;
    }

    try {
      if (editingPayment) {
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
        fetchPayments();
      } else if (editingReceivable) {
        await axios.put(`${API}/receivables/${editingReceivable.id}/edit`, {
          payer_name: payeeName,
          amount: parseFloat(amount),
          due_date: format(dueDate, "yyyy-MM-dd"),
          description,
          recurring,
          upi_id: upiId || null,
          phone_number: phoneNumber || null
        }, {
          headers: getAuthHeader()
        });
        
        toast.success("Receivable updated successfully");
        fetchReceivables();
      }
      
      setIsEditDialogOpen(false);
      setEditingPayment(null);
      setEditingReceivable(null);
      resetForm();
    } catch (error) {
      console.error("Error updating:", error);
      toast.error("Failed to update");
    }
  };

  const handleMarkAsReceived = async (receivableId) => {
    try {
      await axios.put(`${API}/receivables/${receivableId}`, {
        status: "received",
        payment_method: "manual"
      }, {
        headers: getAuthHeader()
      });
      
      toast.success("Marked as received");
      fetchReceivables();
    } catch (error) {
      console.error("Error updating receivable:", error);
      toast.error("Failed to update");
    }
  };

  const handleDeleteReceivable = async (receivableId) => {
    try {
      await axios.delete(`${API}/receivables/${receivableId}`, {
        headers: getAuthHeader()
      });
      toast.success("Receivable deleted");
      fetchReceivables();
    } catch (error) {
      console.error("Error deleting receivable:", error);
      toast.error("Failed to delete receivable");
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

  const getFilteredPayments = (tab) => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    const nextMonth = currentMonth === 11 ? 0 : currentMonth + 1;
    const nextYear = currentMonth === 11 ? currentYear + 1 : currentYear;

    if (tab === "paid") {
      return payments.filter(p => p.status === "paid");
    }

    // Filter out paid payments for other tabs
    const pendingPayments = payments.filter(p => p.status === "pending");

    if (tab === "this-month") {
      return pendingPayments.filter(p => {
        const paymentDate = new Date(p.due_date);
        return paymentDate.getMonth() === currentMonth && paymentDate.getFullYear() === currentYear;
      });
    }

    if (tab === "next-month") {
      return pendingPayments.filter(p => {
        const paymentDate = new Date(p.due_date);
        return paymentDate.getMonth() === nextMonth && paymentDate.getFullYear() === nextYear;
      });
    }

    return pendingPayments;
  };

  const getFilteredReceivables = (tab) => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    const nextMonth = currentMonth === 11 ? 0 : currentMonth + 1;
    const nextYear = currentMonth === 11 ? currentYear + 1 : currentYear;

    if (tab === "received") {
      return receivables.filter(r => r.status === "received");
    }

    const pendingReceivables = receivables.filter(r => r.status === "pending");

    if (tab === "this-month") {
      return pendingReceivables.filter(r => {
        const receivableDate = new Date(r.due_date);
        return receivableDate.getMonth() === currentMonth && receivableDate.getFullYear() === currentYear;
      });
    }

    if (tab === "next-month") {
      return pendingReceivables.filter(r => {
        const receivableDate = new Date(r.due_date);
        return receivableDate.getMonth() === nextMonth && receivableDate.getFullYear() === nextYear;
      });
    }

    return pendingReceivables;
  };

  const getTotalAmount = (items) => {
    return items.reduce((sum, item) => sum + item.amount, 0);
  };

  const getTotalPayables = () => {
    return payments.filter(p => p.status === 'pending').reduce((sum, p) => sum + p.amount, 0);
  };

  const getTotalReceivables = () => {
    return receivables.filter(r => r.status === 'pending').reduce((sum, r) => sum + r.amount, 0);
  };

  const getNetBalance = () => {
    return getTotalReceivables() - getTotalPayables();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-cyan-50">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-lg flex items-center justify-center">
                  <Bell className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-gray-900" data-testid="app-title">PaymentBuddy</h1>
                  <p className="text-sm text-gray-600">Track & manage your finances</p>
                </div>
              </div>
              
              {/* View Mode Toggle */}
              <div className="flex gap-2 bg-gray-100 p-1 rounded-lg">
                <button
                  onClick={() => setViewMode("payables")}
                  className={`flex items-center gap-2 px-4 py-2 rounded-md transition-colors ${
                    viewMode === "payables"
                      ? "bg-white shadow text-red-600 font-medium"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                  data-testid="btn-payables"
                >
                  <TrendingDown className="w-4 h-4" />
                  <span>Payables</span>
                </button>
                <button
                  onClick={() => setViewMode("receivables")}
                  className={`flex items-center gap-2 px-4 py-2 rounded-md transition-colors ${
                    viewMode === "receivables"
                      ? "bg-white shadow text-green-600 font-medium"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                  data-testid="btn-receivables"
                >
                  <TrendingUp className="w-4 h-4" />
                  <span>Receivables</span>
                </button>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              {/* Net Balance */}
              <div className="hidden md:flex flex-col items-end bg-white/60 px-4 py-2 rounded-lg">
                <span className="text-xs text-gray-600">Net Balance</span>
                <span className={`text-lg font-bold ${getNetBalance() >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  ₹{Math.abs(getNetBalance()).toLocaleString('en-IN')}
                  <span className="text-xs ml-1">{getNetBalance() >= 0 ? '↑' : '↓'}</span>
                </span>
                <span className="text-xs text-gray-500">
                  Payable: ₹{getTotalPayables().toLocaleString('en-IN')} | Receivable: ₹{getTotalReceivables().toLocaleString('en-IN')}
                </span>
              </div>
              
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
                    className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600 h-10 w-10 p-0 rounded-full shadow-lg" 
                    data-testid="add-payment-btn"
                    title={`Add ${viewMode === "payables" ? "Payment" : "Receivable"}`}
                  >
                    <Plus className="w-5 h-5" />
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto" data-testid="add-payment-dialog">
                  <DialogHeader>
                    <DialogTitle>Add New {viewMode === "payables" ? "Payment" : "Receivable"}</DialogTitle>
                    <DialogDescription>
                      {viewMode === "payables" 
                        ? "Add a payment to track and get reminders until it's paid."
                        : "Add money you're expecting to receive."}
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleAddItem} className="space-y-4 mt-4">
                    <div className="space-y-2">
                      <Label htmlFor="payeeName">{viewMode === "payables" ? "Payee Name" : "Payer Name"} *</Label>
                      <Input
                        id="payeeName"
                        data-testid="input-payee-name"
                        value={payeeName}
                        onChange={(e) => setPayeeName(e.target.value)}
                        placeholder={viewMode === "payables" ? "e.g., Electricity Board" : "e.g., John Doe"}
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
                    
                    {/* Phone Number field - only for receivables */}
                    {viewMode === "receivables" && (
                      <div className="space-y-2">
                        <Label htmlFor="phoneNumber">Phone Number (Optional)</Label>
                        <Input
                          id="phoneNumber"
                          data-testid="input-phone-number"
                          type="tel"
                          value={phoneNumber}
                          onChange={(e) => setPhoneNumber(e.target.value)}
                          placeholder="+91 98765 43210"
                        />
                      </div>
                    )}
                    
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
                    <DialogTitle>Edit {editingPayment ? "Payment" : "Receivable"}</DialogTitle>
                    <DialogDescription>
                      Update {editingPayment ? "payment" : "receivable"} details.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleEditPayment} className="space-y-4 mt-4">
                    <div className="space-y-2">
                      <Label htmlFor="edit-payeeName">{editingPayment ? "Payee Name" : "Payer Name"} *</Label>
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
                    
                    {/* Phone Number field - only for receivables */}
                    {editingReceivable && (
                      <div className="space-y-2">
                        <Label htmlFor="edit-phoneNumber">Phone Number (Optional)</Label>
                        <Input
                          id="edit-phoneNumber"
                          data-testid="edit-input-phone-number"
                          type="tel"
                          value={phoneNumber}
                          onChange={(e) => setPhoneNumber(e.target.value)}
                          placeholder="+91 98765 43210"
                        />
                      </div>
                    )}
                    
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
                        Update {editingPayment ? "Payment" : "Receivable"}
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
        {loading ? (
          <div className="text-center py-12">
            <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-blue-500 border-r-transparent"></div>
            <p className="mt-4 text-gray-600">Loading...</p>
          </div>
        ) : viewMode === "payables" ? (
          <div className="space-y-6">
            {/* This Month Widget */}
            <div className="bg-white rounded-xl shadow-md p-6" data-testid="widget-this-month">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-gray-900">This Month</h2>
                <div className="flex flex-col items-end">
                  <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100">
                    ₹{getTotalAmount(getFilteredPayments("this-month")).toLocaleString('en-IN')}
                  </Badge>
                  <span className="text-xs text-gray-500 mt-1">Pending only</span>
                </div>
              </div>
              
              {getFilteredPayments("this-month").length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <p>No payments for this month</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {getFilteredPayments("this-month").map((payment) => (
                    <PaymentCard 
                      key={payment.id} 
                      payment={payment}
                      onEdit={handleEditClick}
                      onDelete={handleDeletePayment}
                      onMarkPaid={handleMarkAsPaid}
                      generateUpiLink={generateUpiLink}
                      getStatusBadge={getStatusBadge}
                      formatDate={formatDate}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Next Month Widget */}
            <div className="bg-white rounded-xl shadow-md p-6" data-testid="widget-next-month">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-gray-900">Next Month</h2>
                <Badge className="bg-purple-100 text-purple-700 hover:bg-purple-100">
                  {getFilteredPayments("next-month").length} payments
                </Badge>
              </div>
              
              {getFilteredPayments("next-month").length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <p>No payments for next month</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {getFilteredPayments("next-month").map((payment) => (
                    <PaymentCard 
                      key={payment.id} 
                      payment={payment}
                      onEdit={handleEditClick}
                      onDelete={handleDeletePayment}
                      onMarkPaid={handleMarkAsPaid}
                      generateUpiLink={generateUpiLink}
                      getStatusBadge={getStatusBadge}
                      formatDate={formatDate}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Receivables This Month */}
            <div className="bg-white rounded-xl shadow-md p-6" data-testid="widget-receivables-this-month">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-gray-900">This Month</h2>
                <div className="flex flex-col items-end">
                  <Badge className="bg-green-100 text-green-700 hover:bg-green-100">
                    ₹{getTotalAmount(getFilteredReceivables("this-month")).toLocaleString('en-IN')}
                  </Badge>
                  <span className="text-xs text-gray-500 mt-1">Pending only</span>
                </div>
              </div>
              
              {getFilteredReceivables("this-month").length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <p>No receivables for this month</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {getFilteredReceivables("this-month").map((receivable) => (
                    <ReceivableCard 
                      key={receivable.id} 
                      receivable={receivable}
                      onEdit={handleEditReceivableClick}
                      onDelete={handleDeleteReceivable}
                      onMarkReceived={handleMarkAsReceived}
                      getStatusBadge={getStatusBadge}
                      formatDate={formatDate}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Receivables Next Month */}
            <div className="bg-white rounded-xl shadow-md p-6" data-testid="widget-receivables-next-month">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-gray-900">Next Month</h2>
                <Badge className="bg-purple-100 text-purple-700 hover:bg-purple-100">
                  {getFilteredReceivables("next-month").length} receivables
                </Badge>
              </div>
              
              {getFilteredReceivables("next-month").length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <p>No receivables for next month</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {getFilteredReceivables("next-month").map((receivable) => (
                    <ReceivableCard 
                      key={receivable.id} 
                      receivable={receivable}
                      onEdit={handleEditReceivableClick}
                      onDelete={handleDeleteReceivable}
                      onMarkReceived={handleMarkAsReceived}
                      getStatusBadge={getStatusBadge}
                      formatDate={formatDate}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Received History */}
            <div className="bg-white rounded-xl shadow-md p-6" data-testid="widget-received-history">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-gray-900">Received History</h2>
                <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
                  {getFilteredReceivables("received").length} received
                </Badge>
              </div>
              
              {getFilteredReceivables("received").length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <p>No received history yet</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {getFilteredReceivables("received").map((receivable) => (
                    <ReceivableCard 
                      key={receivable.id} 
                      receivable={receivable}
                      onEdit={handleEditReceivableClick}
                      onDelete={handleDeleteReceivable}
                      onMarkReceived={handleMarkAsReceived}
                      getStatusBadge={getStatusBadge}
                      formatDate={formatDate}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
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
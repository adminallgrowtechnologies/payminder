import React from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Edit, Trash2, Check, ExternalLink, MoreVertical, Smartphone, CreditCard } from "lucide-react";

const PaymentCard = ({ 
  payment, 
  onEdit, 
  onDelete, 
  onMarkPaid, 
  generateUpiLink, 
  getStatusBadge, 
  formatDate 
}) => {
  return (
    <Card className="hover:shadow-md transition-shadow" data-testid="payment-card">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <h3 className="font-semibold text-gray-900 truncate" data-testid="payment-payee">
                {payment.payee_name}
              </h3>
              {getStatusBadge(payment)}
              {payment.recurring && (
                <Badge variant="outline" className="text-xs text-blue-600 border-blue-600">
                  Recurring
                </Badge>
              )}
            </div>
            
            <div className="space-y-1">
              <p className="text-xl font-bold text-gray-900" data-testid="payment-amount">
                ₹{payment.amount.toFixed(2)}
              </p>
              <p className="text-sm text-gray-600" data-testid="payment-due-date">
                Due: {formatDate(payment.due_date)}
              </p>
              {payment.description && (
                <p className="text-xs text-gray-500 line-clamp-2" data-testid="payment-description">
                  {payment.description}
                </p>
              )}
            </div>
          </div>
          
          <div className="flex flex-col gap-2">
            {/* Pay Now Button */}
            {payment.status === 'pending' && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button 
                    size="sm" 
                    className="bg-gradient-to-r from-emerald-500 to-green-500 hover:from-emerald-600 hover:to-green-600 whitespace-nowrap"
                    data-testid="pay-now-btn"
                  >
                    <ExternalLink className="w-3 h-3 mr-1" />
                    Pay Now
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem 
                    onClick={() => {
                      window.open(generateUpiLink(payment, 'gpay'), '_blank');
                      setTimeout(() => onMarkPaid(payment.id, 'gpay'), 1000);
                    }}
                    data-testid="pay-gpay"
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-full bg-blue-500 flex items-center justify-center text-white text-xs font-bold">
                        G
                      </div>
                      <span>Google Pay</span>
                    </div>
                  </DropdownMenuItem>
                  
                  <DropdownMenuItem 
                    onClick={() => {
                      window.open(generateUpiLink(payment, 'phonepe'), '_blank');
                      setTimeout(() => onMarkPaid(payment.id, 'phonepe'), 1000);
                    }}
                    data-testid="pay-phonepe"
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-full bg-purple-600 flex items-center justify-center text-white text-xs font-bold">
                        P
                      </div>
                      <span>PhonePe</span>
                    </div>
                  </DropdownMenuItem>
                  
                  <DropdownMenuItem 
                    onClick={() => {
                      window.open(generateUpiLink(payment, 'paytm'), '_blank');
                      setTimeout(() => onMarkPaid(payment.id, 'paytm'), 1000);
                    }}
                    data-testid="pay-paytm"
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-full bg-blue-400 flex items-center justify-center text-white text-xs font-bold">
                        PT
                      </div>
                      <span>Paytm</span>
                    </div>
                  </DropdownMenuItem>
                  
                  <DropdownMenuSeparator />
                  
                  <DropdownMenuItem 
                    onClick={() => {
                      window.open(generateUpiLink(payment), '_blank');
                      setTimeout(() => onMarkPaid(payment.id, 'upi'), 1000);
                    }}
                    data-testid="pay-other"
                  >
                    <div className="flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-gray-600" />
                      <span>Other UPI Apps</span>
                    </div>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            
            {/* Mark as Paid Button */}
            {payment.status === 'pending' && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onMarkPaid(payment.id, 'manual')}
                data-testid="mark-paid-btn"
                className="whitespace-nowrap"
              >
                <Check className="w-3 h-3 mr-1" />
                Mark Paid
              </Button>
            )}
            
            {/* Paid Status */}
            {payment.status === 'paid' && (
              <div className="flex items-center gap-1 text-emerald-600 text-sm">
                <Check className="w-4 h-4" />
                <span className="font-medium">Paid</span>
              </div>
            )}
            
            {/* Actions Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button 
                  size="sm" 
                  variant="ghost"
                  className="h-8 w-8 p-0"
                  data-testid="payment-actions-btn"
                >
                  <MoreVertical className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {payment.status === 'pending' && (
                  <>
                    <DropdownMenuItem 
                      onClick={() => onEdit(payment)}
                      data-testid="edit-payment-btn"
                    >
                      <Edit className="w-3 h-3 mr-2" />
                      Edit
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem 
                  onClick={() => onDelete(payment.id)}
                  className="text-red-600 focus:text-red-600"
                  data-testid="delete-payment-btn"
                >
                  <Trash2 className="w-3 h-3 mr-2" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default PaymentCard;
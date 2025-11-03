import React from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { 
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Edit, Trash2, Check, ExternalLink, MoreVertical } from "lucide-react";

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
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <h3 className="font-semibold text-gray-900" data-testid="payment-payee">
                {payment.payee_name}
              </h3>
              {getStatusBadge(payment)}
            </div>
            
            <div className="space-y-1">
              <p className="text-lg font-bold text-gray-900" data-testid="payment-amount">
                ₹{payment.amount.toFixed(2)}
              </p>
              <p className="text-sm text-gray-600" data-testid="payment-due-date">
                Due: {formatDate(payment.due_date)}
              </p>
              {payment.description && (
                <p className="text-sm text-gray-500" data-testid="payment-description">
                  {payment.description}
                </p>
              )}
              {payment.recurring && (
                <p className="text-xs text-blue-600 font-medium">
                  🔄 Recurring Monthly
                </p>
              )}
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {/* UPI Payment Options */}
            {payment.status === 'pending' && payment.upi_id && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button 
                    size="sm" 
                    variant="outline"
                    className="text-green-600 border-green-200 hover:bg-green-50"
                    data-testid="upi-pay-btn"
                  >
                    <ExternalLink className="w-3 h-3 mr-1" />
                    Pay via UPI
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <a 
                      href={generateUpiLink(payment, 'gpay')} 
                      className="flex items-center"
                      data-testid="gpay-link"
                    >
                      Google Pay
                    </a>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a 
                      href={generateUpiLink(payment, 'phonepe')} 
                      className="flex items-center"
                      data-testid="phonepe-link"
                    >
                      PhonePe
                    </a>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a 
                      href={generateUpiLink(payment, 'paytm')} 
                      className="flex items-center"
                      data-testid="paytm-link"
                    >
                      Paytm
                    </a>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <a 
                      href={generateUpiLink(payment)} 
                      className="flex items-center"
                      data-testid="generic-upi-link"
                    >
                      Other UPI Apps
                    </a>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            
            {/* Mark as Paid Button */}
            {payment.status === 'pending' && (
              <Button
                size="sm"
                variant="default"
                className="bg-emerald-500 hover:bg-emerald-600"
                onClick={() => onMarkPaid(payment.id, 'manual')}
                data-testid="mark-paid-btn"
              >
                <Check className="w-3 h-3 mr-1" />
                Mark Paid
              </Button>
            )}
            
            {/* Actions Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button 
                  size="sm" 
                  variant="ghost"
                  data-testid="payment-actions-btn"
                >
                  <MoreVertical className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem 
                  onClick={() => onEdit(payment)}
                  data-testid="edit-payment-btn"
                >
                  <Edit className="w-3 h-3 mr-2" />
                  Edit
                </DropdownMenuItem>
                <DropdownMenuSeparator />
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
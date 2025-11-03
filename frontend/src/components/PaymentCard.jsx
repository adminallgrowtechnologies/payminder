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
import { Edit, Trash2, ExternalLink, Smartphone } from "lucide-react";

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
          
          <div className="flex items-center gap-2">
            {/* Pay Now Button */}
            {payment.status === 'pending' && (
              <>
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
                      onClick={() => onMarkPaid(payment.id, 'manual')}
                      data-testid="mark-paid-option"
                    >
                      <div className="flex items-center gap-2">
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span>Mark as Paid</span>
                      </div>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                
                {/* Edit Button */}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onEdit(payment)}
                  data-testid="edit-payment-btn"
                  className="h-9 w-9 p-0"
                >
                  <Edit className="w-4 h-4 text-blue-600" />
                </Button>
              </>
            )}
            
            {/* Paid Status */}
            {payment.status === 'paid' && (
              <Badge className="bg-emerald-500 text-white">
                Paid via {payment.payment_method}
              </Badge>
            )}
            
            {/* Delete Button */}
            <Button
              size="sm"
              variant="outline"
              onClick={() => onDelete(payment.id)}
              data-testid="delete-payment-btn"
              className="h-9 w-9 p-0 border-red-200 hover:bg-red-50"
            >
              <Trash2 className="w-4 h-4 text-red-600" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default PaymentCard;
import React from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Edit, Trash2, Check, Phone, MessageCircle } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const ReceivableCard = ({ 
  receivable, 
  onEdit, 
  onDelete, 
  onMarkReceived, 
  getStatusBadge, 
  formatDate 
}) => {
  const handleCall = () => {
    if (receivable.phone_number) {
      window.location.href = `tel:${receivable.phone_number}`;
    }
  };

  const handleMessage = () => {
    if (receivable.phone_number) {
      window.location.href = `sms:${receivable.phone_number}`;
    }
  };

  return (
    <Card className="hover:shadow-md transition-shadow" data-testid="receivable-card">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <h3 className="font-semibold text-gray-900 truncate" data-testid="receivable-payer">
                {receivable.payer_name}
              </h3>
              {getStatusBadge(receivable)}
              {receivable.recurring && (
                <Badge variant="outline" className="text-xs text-blue-600 border-blue-600">
                  Recurring
                </Badge>
              )}
            </div>
            
            <div className="space-y-1">
              <p className="text-xl font-bold text-green-600" data-testid="receivable-amount">
                ₹{receivable.amount.toFixed(2)}
              </p>
              <p className="text-sm text-gray-600" data-testid="receivable-due-date">
                Expected: {formatDate(receivable.due_date)}
              </p>
              {receivable.phone_number && (
                <p className="text-sm text-gray-600 flex items-center gap-1" data-testid="receivable-phone">
                  <Phone className="w-3 h-3" />
                  {receivable.phone_number}
                </p>
              )}
              {receivable.description && (
                <p className="text-xs text-gray-500 line-clamp-2" data-testid="receivable-description">
                  {receivable.description}
                </p>
              )}
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {/* Contact Button */}
            {receivable.phone_number && receivable.status === 'pending' && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-9 w-9 p-0"
                    data-testid="contact-btn"
                    title="Contact"
                  >
                    <Phone className="w-4 h-4 text-blue-600" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={handleCall} data-testid="call-option">
                    <Phone className="w-4 h-4 mr-2" />
                    Call
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleMessage} data-testid="message-option">
                    <MessageCircle className="w-4 h-4 mr-2" />
                    Message
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {/* Mark as Received Button */}
            {receivable.status === 'pending' && (
              <>
                <Button
                  size="sm"
                  className="bg-gradient-to-r from-emerald-500 to-green-500 hover:from-emerald-600 hover:to-green-600 whitespace-nowrap"
                  onClick={() => onMarkReceived(receivable.id)}
                  data-testid="mark-received-btn"
                >
                  <Check className="w-3 h-3 mr-1" />
                  Mark Received
                </Button>
                
                {/* Edit Button */}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onEdit(receivable)}
                  data-testid="edit-receivable-btn"
                  className="h-9 w-9 p-0"
                >
                  <Edit className="w-4 h-4 text-blue-600" />
                </Button>
              </>
            )}
            
            {/* Received Status */}
            {receivable.status === 'received' && (
              <Badge className="bg-emerald-500 text-white">
                Received
              </Badge>
            )}
            
            {/* Delete Button */}
            <Button
              size="sm"
              variant="outline"
              onClick={() => onDelete(receivable.id)}
              data-testid="delete-receivable-btn"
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

export default ReceivableCard;

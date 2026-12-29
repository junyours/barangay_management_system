// src/api/payments.ts

import api from "./client";

export interface Payment {
  id: number;
  resident_id: number;
  or_number: string;
  amount: number;
  payment_type: string;
  payment_method: "Cash" | "GCash";
  description: string | null;
  status: "pending" | "completed" | "failed";
  paid_at: string | null;
  created_at: string;
}

export const paymentsApi = {
  // Resident: submit a cash payment request
  processPayment: async (data: {
    request_id: number;
    amount: number;
  }): Promise<{ payment: Payment; receipt: any | null; message: string }> => {
    const response = await api.post("/resident/payments", {
      request_id: data.request_id,
      amount: data.amount,
      payment_method: "Cash", // ✅ correct case, matches backend `in:Cash,GCash`
    });
    return response.data.data;
  },

  getPaymentReceipt: async (id: number): Promise<any> => {
    const response = await api.get(`/resident/payments/${id}/receipt`);
    return response.data.data;
  },

  getMyPayments: async (): Promise<Payment[]> => {
    const response = await api.get("/resident/payments");
    return response.data.data;
  },

  // Treasurer: list pending payments (web)
  listPending: async (): Promise<Payment[]> => {
    const response = await api.get("/web/payments", {
      params: { status: "pending" },
    });
    const payload = response.data?.data ?? response.data ?? [];
    return Array.isArray(payload) ? payload : payload.data ?? [];
  },

  // Treasurer: confirm a payment
  confirmPayment: async (id: number): Promise<Payment> => {
    const response = await api.post(`/web/payments/${id}/confirm`);
    return response.data.data;
  },

  // Treasurer: reject a payment
  rejectPayment: async (id: number, reason: string): Promise<Payment> => {
    const response = await api.post(`/web/payments/${id}/reject`, { reason });
    return response.data.data;
  },
};

export default paymentsApi;
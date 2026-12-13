export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          business_id: string | null;
          created_at: string;
          entity_id: string | null;
          entity_type: string;
          id: string;
          metadata: NonNullable<Json>;
          supplier_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          business_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type: string;
          id?: string;
          metadata?: NonNullable<Json>;
          supplier_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          business_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string;
          id?: string;
          metadata?: NonNullable<Json>;
          supplier_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_logs_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_logs_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
        ];
      };
      business_members: {
        Row: {
          business_id: string;
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["member_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["member_role"];
          user_id: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["member_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "business_members_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "business_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      business_payment_methods: {
        Row: {
          account_name: string;
          account_number: string;
          bank_name: string | null;
          branch: string | null;
          business_id: string;
          instructions: string | null;
          method: Database["public"]["Enums"]["payment_method"];
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_name: string;
          account_number: string;
          bank_name?: string | null;
          branch?: string | null;
          business_id: string;
          instructions?: string | null;
          method: Database["public"]["Enums"]["payment_method"];
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          account_name?: string;
          account_number?: string;
          bank_name?: string | null;
          branch?: string | null;
          business_id?: string;
          instructions?: string | null;
          method?: Database["public"]["Enums"]["payment_method"];
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "business_payment_methods_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "business_payment_methods_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      business_pesepay_settings: {
        Row: {
          business_id: string;
          enabled: boolean;
          encryption_key_secret: string;
          integration_key_secret: string;
          key_hint: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          enabled?: boolean;
          encryption_key_secret: string;
          integration_key_secret: string;
          key_hint: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          business_id?: string;
          enabled?: boolean;
          encryption_key_secret?: string;
          integration_key_secret?: string;
          key_hint?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "business_pesepay_settings_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: true;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "business_pesepay_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      businesses: {
        Row: {
          address: string | null;
          city: string;
          created_at: string;
          created_by: string | null;
          email: string | null;
          id: string;
          name: string;
          phone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          city: string;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          id?: string;
          name: string;
          phone: string;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          city?: string;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          id?: string;
          name?: string;
          phone?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "businesses_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_accounts: {
        Row: {
          created_at: string;
          email_updates: boolean;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email_updates?: boolean;
          user_id: string;
        };
        Update: {
          created_at?: string;
          email_updates?: boolean;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customer_accounts_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_repair_links: {
        Row: {
          business_id: string;
          created_at: string;
          repair_job_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          repair_job_id: string;
          user_id: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          repair_job_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customer_repair_links_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_balances";
            referencedColumns: ["repair_job_id", "business_id"];
          },
          {
            foreignKeyName: "customer_repair_links_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_job_list";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "customer_repair_links_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_jobs";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "customer_repair_links_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "customer_accounts";
            referencedColumns: ["user_id"];
          },
        ];
      };
      customers: {
        Row: {
          business_id: string;
          created_at: string;
          created_by: string | null;
          email: string | null;
          full_name: string;
          id: string;
          notes: string | null;
          phone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          full_name: string;
          id?: string;
          notes?: string | null;
          phone: string;
          updated_at?: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          full_name?: string;
          id?: string;
          notes?: string | null;
          phone?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customers_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customers_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      devices: {
        Row: {
          brand: string;
          business_id: string;
          colour: string | null;
          created_at: string;
          created_by: string | null;
          customer_id: string;
          device_type: Database["public"]["Enums"]["device_type"];
          id: string;
          model: string;
          notes: string | null;
          serial_number: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          brand: string;
          business_id: string;
          colour?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          device_type: Database["public"]["Enums"]["device_type"];
          id?: string;
          model: string;
          notes?: string | null;
          serial_number?: string | null;
          updated_at?: string;
        };
        Update: {
          brand?: string;
          business_id?: string;
          colour?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          device_type?: Database["public"]["Enums"]["device_type"];
          id?: string;
          model?: string;
          notes?: string | null;
          serial_number?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "devices_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "devices_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "devices_customer_fkey";
            columns: ["customer_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id", "business_id"];
          },
        ];
      };
      email_notifications: {
        Row: {
          attempts: number;
          business_id: string;
          claimed_at: string | null;
          created_at: string;
          id: string;
          last_error: string | null;
          next_attempt_at: string;
          provider_message_id: string | null;
          repair_job_id: string;
          sent_at: string | null;
          status: Database["public"]["Enums"]["email_notification_status"];
          status_history_id: string;
          to_status: Database["public"]["Enums"]["repair_status"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          business_id: string;
          claimed_at?: string | null;
          created_at?: string;
          id?: string;
          last_error?: string | null;
          next_attempt_at?: string;
          provider_message_id?: string | null;
          repair_job_id: string;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["email_notification_status"];
          status_history_id: string;
          to_status: Database["public"]["Enums"]["repair_status"];
          user_id: string;
        };
        Update: {
          attempts?: number;
          business_id?: string;
          claimed_at?: string | null;
          created_at?: string;
          id?: string;
          last_error?: string | null;
          next_attempt_at?: string;
          provider_message_id?: string | null;
          repair_job_id?: string;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["email_notification_status"];
          status_history_id?: string;
          to_status?: Database["public"]["Enums"]["repair_status"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "email_notifications_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_balances";
            referencedColumns: ["repair_job_id", "business_id"];
          },
          {
            foreignKeyName: "email_notifications_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_job_list";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "email_notifications_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_jobs";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "email_notifications_status_history_id_fkey";
            columns: ["status_history_id"];
            isOneToOne: false;
            referencedRelation: "repair_status_history";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "email_notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "customer_accounts";
            referencedColumns: ["user_id"];
          },
        ];
      };
      parts_categories: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          is_active: boolean;
          name: string;
          slug: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          slug: string;
          sort_order?: number;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          slug?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      parts_request_recipients: {
        Row: {
          business_id: string;
          created_at: string;
          id: string;
          parts_request_id: string;
          supplier_id: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          id?: string;
          parts_request_id: string;
          supplier_id: string;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          id?: string;
          parts_request_id?: string;
          supplier_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "parts_request_recipients_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "parts_request_recipients_request_fkey";
            columns: ["parts_request_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "parts_request_list";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "parts_request_recipients_request_fkey";
            columns: ["parts_request_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "parts_requests";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "parts_request_recipients_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
        ];
      };
      parts_requests: {
        Row: {
          accepted_at: string | null;
          business_id: string;
          cancelled_at: string | null;
          category_id: string;
          created_at: string;
          created_by: string | null;
          description: string | null;
          device_make: string | null;
          device_model: string | null;
          id: string;
          needed_by: string | null;
          part_name: string;
          preferred_condition:
            Database["public"]["Enums"]["part_condition"] | null;
          quantity: number;
          reference: string;
          repair_job_id: string | null;
          request_key: string;
          status: Database["public"]["Enums"]["parts_request_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          business_id: string;
          cancelled_at?: string | null;
          category_id: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          device_make?: string | null;
          device_model?: string | null;
          id?: string;
          needed_by?: string | null;
          part_name: string;
          preferred_condition?:
            Database["public"]["Enums"]["part_condition"] | null;
          quantity?: number;
          reference: string;
          repair_job_id?: string | null;
          request_key: string;
          status?: Database["public"]["Enums"]["parts_request_status"];
          updated_at?: string;
        };
        Update: {
          accepted_at?: string | null;
          business_id?: string;
          cancelled_at?: string | null;
          category_id?: string;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          device_make?: string | null;
          device_model?: string | null;
          id?: string;
          needed_by?: string | null;
          part_name?: string;
          preferred_condition?:
            Database["public"]["Enums"]["part_condition"] | null;
          quantity?: number;
          reference?: string;
          repair_job_id?: string | null;
          request_key?: string;
          status?: Database["public"]["Enums"]["parts_request_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "parts_requests_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "parts_requests_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "parts_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "parts_requests_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "parts_requests_repair_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_balances";
            referencedColumns: ["repair_job_id", "business_id"];
          },
          {
            foreignKeyName: "parts_requests_repair_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_job_list";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "parts_requests_repair_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_jobs";
            referencedColumns: ["id", "business_id"];
          },
        ];
      };
      payment_notices: {
        Row: {
          amount: number;
          business_id: string;
          created_at: string;
          currency: Database["public"]["Enums"]["currency_code"];
          id: string;
          method: Database["public"]["Enums"]["payment_method"];
          note: string | null;
          payment_id: string | null;
          reference: string | null;
          repair_job_id: string;
          review_note: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
          submitted_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          business_id: string;
          created_at?: string;
          currency: Database["public"]["Enums"]["currency_code"];
          id?: string;
          method: Database["public"]["Enums"]["payment_method"];
          note?: string | null;
          payment_id?: string | null;
          reference?: string | null;
          repair_job_id: string;
          review_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          submitted_by?: string | null;
        };
        Update: {
          amount?: number;
          business_id?: string;
          created_at?: string;
          currency?: Database["public"]["Enums"]["currency_code"];
          id?: string;
          method?: Database["public"]["Enums"]["payment_method"];
          note?: string | null;
          payment_id?: string | null;
          reference?: string | null;
          repair_job_id?: string;
          review_note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          submitted_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payment_notices_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_balances";
            referencedColumns: ["repair_job_id", "business_id"];
          },
          {
            foreignKeyName: "payment_notices_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_job_list";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "payment_notices_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_jobs";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "payment_notices_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payment_list";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_notices_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_notices_reviewed_by_fkey";
            columns: ["reviewed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_notices_submitted_by_fkey";
            columns: ["submitted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: {
          amount: number;
          business_id: string;
          currency: Database["public"]["Enums"]["currency_code"];
          id: string;
          kind: Database["public"]["Enums"]["payment_kind"];
          method: Database["public"]["Enums"]["payment_method"];
          notes: string | null;
          payment_key: string;
          recorded_at: string;
          recorded_by: string | null;
          reference: string | null;
          repair_job_id: string;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          business_id: string;
          currency: Database["public"]["Enums"]["currency_code"];
          id?: string;
          kind: Database["public"]["Enums"]["payment_kind"];
          method: Database["public"]["Enums"]["payment_method"];
          notes?: string | null;
          payment_key: string;
          recorded_at?: string;
          recorded_by?: string | null;
          reference?: string | null;
          repair_job_id: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          amount?: number;
          business_id?: string;
          currency?: Database["public"]["Enums"]["currency_code"];
          id?: string;
          kind?: Database["public"]["Enums"]["payment_kind"];
          method?: Database["public"]["Enums"]["payment_method"];
          notes?: string | null;
          payment_key?: string;
          recorded_at?: string;
          recorded_by?: string | null;
          reference?: string | null;
          repair_job_id?: string;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payments_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_balances";
            referencedColumns: ["repair_job_id", "business_id"];
          },
          {
            foreignKeyName: "payments_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_job_list";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "payments_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_jobs";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "payments_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_voided_by_fkey";
            columns: ["voided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      pesepay_transactions: {
        Row: {
          amount: number;
          business_id: string;
          completed_at: string | null;
          created_at: string;
          currency: Database["public"]["Enums"]["currency_code"];
          failure_reason: string | null;
          id: string;
          initiated_by: string | null;
          last_checked_at: string | null;
          payment_id: string | null;
          poll_url: string | null;
          reference_number: string | null;
          repair_job_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          business_id: string;
          completed_at?: string | null;
          created_at?: string;
          currency: Database["public"]["Enums"]["currency_code"];
          failure_reason?: string | null;
          id?: string;
          initiated_by?: string | null;
          last_checked_at?: string | null;
          payment_id?: string | null;
          poll_url?: string | null;
          reference_number?: string | null;
          repair_job_id: string;
          status?: string;
        };
        Update: {
          amount?: number;
          business_id?: string;
          completed_at?: string | null;
          created_at?: string;
          currency?: Database["public"]["Enums"]["currency_code"];
          failure_reason?: string | null;
          id?: string;
          initiated_by?: string | null;
          last_checked_at?: string | null;
          payment_id?: string | null;
          poll_url?: string | null;
          reference_number?: string | null;
          repair_job_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pesepay_transactions_initiated_by_fkey";
            columns: ["initiated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pesepay_transactions_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_balances";
            referencedColumns: ["repair_job_id", "business_id"];
          },
          {
            foreignKeyName: "pesepay_transactions_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_job_list";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "pesepay_transactions_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_jobs";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "pesepay_transactions_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payment_list";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pesepay_transactions_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          full_name: string;
          id: string;
          phone: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          full_name?: string;
          id: string;
          phone?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          full_name?: string;
          id?: string;
          phone?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      repair_attachments: {
        Row: {
          business_id: string;
          caption: string | null;
          content_type: string;
          created_at: string;
          file_name: string;
          id: string;
          repair_job_id: string;
          size_bytes: number;
          storage_path: string;
          uploaded_by: string | null;
          visibility: Database["public"]["Enums"]["repair_visibility"];
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          caption?: string | null;
          content_type: string;
          created_at?: string;
          file_name: string;
          id?: string;
          repair_job_id: string;
          size_bytes: number;
          storage_path: string;
          uploaded_by?: string | null;
          visibility?: Database["public"]["Enums"]["repair_visibility"];
        };
        Update: {
          business_id?: string;
          caption?: string | null;
          content_type?: string;
          created_at?: string;
          file_name?: string;
          id?: string;
          repair_job_id?: string;
          size_bytes?: number;
          storage_path?: string;
          uploaded_by?: string | null;
          visibility?: Database["public"]["Enums"]["repair_visibility"];
        };
        Relationships: [
          {
            foreignKeyName: "repair_attachments_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_balances";
            referencedColumns: ["repair_job_id", "business_id"];
          },
          {
            foreignKeyName: "repair_attachments_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_job_list";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "repair_attachments_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_jobs";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "repair_attachments_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      repair_jobs: {
        Row: {
          business_id: string;
          collected_at: string | null;
          completed_at: string | null;
          created_at: string;
          created_by: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          customer_id: string;
          deposit_required: number | null;
          device_id: string;
          diagnosis: string | null;
          estimate_amount: number | null;
          id: string;
          intake_condition: string | null;
          intake_key: string;
          promised_at: string | null;
          received_at: string;
          reference: string;
          reported_fault: string;
          status: Database["public"]["Enums"]["repair_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          collected_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: Database["public"]["Enums"]["currency_code"];
          customer_id: string;
          deposit_required?: number | null;
          device_id: string;
          diagnosis?: string | null;
          estimate_amount?: number | null;
          id?: string;
          intake_condition?: string | null;
          intake_key: string;
          promised_at?: string | null;
          received_at?: string;
          reference: string;
          reported_fault: string;
          status?: Database["public"]["Enums"]["repair_status"];
          updated_at?: string;
        };
        Update: {
          business_id?: string;
          collected_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: Database["public"]["Enums"]["currency_code"];
          customer_id?: string;
          deposit_required?: number | null;
          device_id?: string;
          diagnosis?: string | null;
          estimate_amount?: number | null;
          id?: string;
          intake_condition?: string | null;
          intake_key?: string;
          promised_at?: string | null;
          received_at?: string;
          reference?: string;
          reported_fault?: string;
          status?: Database["public"]["Enums"]["repair_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "repair_jobs_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "repair_jobs_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "repair_jobs_customer_fkey";
            columns: ["customer_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "repair_jobs_device_fkey";
            columns: ["device_id", "customer_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "device_list";
            referencedColumns: ["id", "customer_id", "business_id"];
          },
          {
            foreignKeyName: "repair_jobs_device_fkey";
            columns: ["device_id", "customer_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "devices";
            referencedColumns: ["id", "customer_id", "business_id"];
          },
        ];
      };
      repair_notes: {
        Row: {
          author_id: string | null;
          body: string;
          business_id: string;
          created_at: string;
          id: string;
          repair_job_id: string;
          seen_by_customer_at: string | null;
          visibility: Database["public"]["Enums"]["repair_visibility"];
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          body: string;
          business_id: string;
          created_at?: string;
          id?: string;
          repair_job_id: string;
          seen_by_customer_at?: string | null;
          visibility?: Database["public"]["Enums"]["repair_visibility"];
        };
        Update: {
          author_id?: string | null;
          body?: string;
          business_id?: string;
          created_at?: string;
          id?: string;
          repair_job_id?: string;
          seen_by_customer_at?: string | null;
          visibility?: Database["public"]["Enums"]["repair_visibility"];
        };
        Relationships: [
          {
            foreignKeyName: "repair_notes_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "repair_notes_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_balances";
            referencedColumns: ["repair_job_id", "business_id"];
          },
          {
            foreignKeyName: "repair_notes_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_job_list";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "repair_notes_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_jobs";
            referencedColumns: ["id", "business_id"];
          },
        ];
      };
      repair_status_history: {
        Row: {
          business_id: string;
          changed_by: string | null;
          created_at: string;
          from_status: Database["public"]["Enums"]["repair_status"] | null;
          id: string;
          note: string | null;
          repair_job_id: string;
          to_status: Database["public"]["Enums"]["repair_status"];
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          changed_by?: string | null;
          created_at?: string;
          from_status?: Database["public"]["Enums"]["repair_status"] | null;
          id?: string;
          note?: string | null;
          repair_job_id: string;
          to_status: Database["public"]["Enums"]["repair_status"];
        };
        Update: {
          business_id?: string;
          changed_by?: string | null;
          created_at?: string;
          from_status?: Database["public"]["Enums"]["repair_status"] | null;
          id?: string;
          note?: string | null;
          repair_job_id?: string;
          to_status?: Database["public"]["Enums"]["repair_status"];
        };
        Relationships: [
          {
            foreignKeyName: "repair_status_history_changed_by_fkey";
            columns: ["changed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "repair_status_history_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_balances";
            referencedColumns: ["repair_job_id", "business_id"];
          },
          {
            foreignKeyName: "repair_status_history_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_job_list";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "repair_status_history_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_jobs";
            referencedColumns: ["id", "business_id"];
          },
        ];
      };
      repair_status_transitions: {
        Row: {
          from_status: Database["public"]["Enums"]["repair_status"];
          to_status: Database["public"]["Enums"]["repair_status"];
        };
        ComputedFields: never;
        Insert: {
          from_status: Database["public"]["Enums"]["repair_status"];
          to_status: Database["public"]["Enums"]["repair_status"];
        };
        Update: {
          from_status?: Database["public"]["Enums"]["repair_status"];
          to_status?: Database["public"]["Enums"]["repair_status"];
        };
        Relationships: [];
      };
      supplier_members: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["member_role"];
          supplier_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["member_role"];
          supplier_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["member_role"];
          supplier_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "supplier_members_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      supplier_parts_categories: {
        Row: {
          category_id: string;
          created_at: string;
          supplier_id: string;
        };
        ComputedFields: never;
        Insert: {
          category_id: string;
          created_at?: string;
          supplier_id: string;
        };
        Update: {
          category_id?: string;
          created_at?: string;
          supplier_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "supplier_parts_categories_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "parts_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_parts_categories_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
        ];
      };
      supplier_quotes: {
        Row: {
          accepted_at: string | null;
          available_in_days: number;
          business_id: string;
          created_at: string;
          created_by: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          id: string;
          notes: string | null;
          part_condition: Database["public"]["Enums"]["part_condition"];
          parts_request_id: string;
          quantity: number;
          revision: number;
          status: Database["public"]["Enums"]["supplier_quote_status"];
          submitted_at: string;
          supplier_id: string;
          total_price: number | null;
          unit_price: number;
          updated_at: string;
          updated_by: string | null;
          warranty_days: number | null;
          withdrawn_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          available_in_days?: number;
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          currency?: Database["public"]["Enums"]["currency_code"];
          id?: string;
          notes?: string | null;
          part_condition: Database["public"]["Enums"]["part_condition"];
          parts_request_id: string;
          quantity: number;
          revision?: number;
          status?: Database["public"]["Enums"]["supplier_quote_status"];
          submitted_at?: string;
          supplier_id: string;
          total_price?: never;
          unit_price: number;
          updated_at?: string;
          updated_by?: string | null;
          warranty_days?: number | null;
          withdrawn_at?: string | null;
        };
        Update: {
          accepted_at?: string | null;
          available_in_days?: number;
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: Database["public"]["Enums"]["currency_code"];
          id?: string;
          notes?: string | null;
          part_condition?: Database["public"]["Enums"]["part_condition"];
          parts_request_id?: string;
          quantity?: number;
          revision?: number;
          status?: Database["public"]["Enums"]["supplier_quote_status"];
          submitted_at?: string;
          supplier_id?: string;
          total_price?: never;
          unit_price?: number;
          updated_at?: string;
          updated_by?: string | null;
          warranty_days?: number | null;
          withdrawn_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "supplier_quotes_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_quotes_recipient_fkey";
            columns: ["parts_request_id", "supplier_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "parts_request_recipients";
            referencedColumns: [
              "parts_request_id",
              "supplier_id",
              "business_id",
            ];
          },
          {
            foreignKeyName: "supplier_quotes_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_quotes_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      suppliers: {
        Row: {
          address: string | null;
          city: string;
          contact_person: string | null;
          created_at: string;
          created_by: string | null;
          delivers_nationwide: boolean;
          email: string | null;
          id: string;
          name: string;
          phone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          city: string;
          contact_person?: string | null;
          created_at?: string;
          created_by?: string | null;
          delivers_nationwide?: boolean;
          email?: string | null;
          id?: string;
          name: string;
          phone: string;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          city?: string;
          contact_person?: string | null;
          created_at?: string;
          created_by?: string | null;
          delivers_nationwide?: boolean;
          email?: string | null;
          id?: string;
          name?: string;
          phone?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "suppliers_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      team_invites: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          business_id: string | null;
          created_at: string;
          created_by: string | null;
          expires_at: string;
          id: string;
          revoked_at: string | null;
          revoked_by: string | null;
          role: Database["public"]["Enums"]["member_role"];
          supplier_id: string | null;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          business_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          expires_at: string;
          id?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          role?: Database["public"]["Enums"]["member_role"];
          supplier_id?: string | null;
          token_hash: string;
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          business_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          id?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          role?: Database["public"]["Enums"]["member_role"];
          supplier_id?: string | null;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "team_invites_accepted_by_fkey";
            columns: ["accepted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "team_invites_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "team_invites_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "team_invites_revoked_by_fkey";
            columns: ["revoked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "team_invites_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
        ];
      };
      tracking_links: {
        Row: {
          business_id: string;
          created_at: string;
          created_by: string | null;
          expires_at: string;
          id: string;
          last_viewed_at: string | null;
          repair_job_id: string;
          revoked_at: string | null;
          revoked_by: string | null;
          token_hash: string;
          view_count: number;
        };
        ComputedFields: never;
        Insert: {
          business_id: string;
          created_at?: string;
          created_by?: string | null;
          expires_at: string;
          id?: string;
          last_viewed_at?: string | null;
          repair_job_id: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          token_hash: string;
          view_count?: number;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          id?: string;
          last_viewed_at?: string | null;
          repair_job_id?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          token_hash?: string;
          view_count?: number;
        };
        Relationships: [
          {
            foreignKeyName: "tracking_links_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tracking_links_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tracking_links_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_balances";
            referencedColumns: ["repair_job_id", "business_id"];
          },
          {
            foreignKeyName: "tracking_links_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_job_list";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "tracking_links_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_jobs";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "tracking_links_revoked_by_fkey";
            columns: ["revoked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      device_list: {
        Row: {
          brand: string | null;
          business_id: string | null;
          colour: string | null;
          created_at: string | null;
          customer_id: string | null;
          customer_name: string | null;
          customer_phone: string | null;
          device_type: Database["public"]["Enums"]["device_type"] | null;
          id: string | null;
          model: string | null;
          serial_number: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "devices_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "devices_customer_fkey";
            columns: ["customer_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id", "business_id"];
          },
        ];
      };
      parts_request_list: {
        Row: {
          business_id: string | null;
          category_id: string | null;
          category_name: string | null;
          created_at: string | null;
          device_make: string | null;
          device_model: string | null;
          id: string | null;
          needed_by: string | null;
          part_name: string | null;
          quantity: number | null;
          quote_count: number | null;
          recipient_count: number | null;
          reference: string | null;
          repair_job_id: string | null;
          repair_reference: string | null;
          status: Database["public"]["Enums"]["parts_request_status"] | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "parts_requests_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "parts_requests_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "parts_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "parts_requests_repair_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_balances";
            referencedColumns: ["repair_job_id", "business_id"];
          },
          {
            foreignKeyName: "parts_requests_repair_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_job_list";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "parts_requests_repair_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_jobs";
            referencedColumns: ["id", "business_id"];
          },
        ];
      };
      payment_list: {
        Row: {
          amount: number | null;
          business_id: string | null;
          currency: Database["public"]["Enums"]["currency_code"] | null;
          customer_name: string | null;
          id: string | null;
          kind: Database["public"]["Enums"]["payment_kind"] | null;
          method: Database["public"]["Enums"]["payment_method"] | null;
          recorded_at: string | null;
          recorded_by_name: string | null;
          reference: string | null;
          repair_job_id: string | null;
          repair_reference: string | null;
          void_reason: string | null;
          voided_at: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "payments_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_balances";
            referencedColumns: ["repair_job_id", "business_id"];
          },
          {
            foreignKeyName: "payments_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_job_list";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "payments_job_fkey";
            columns: ["repair_job_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "repair_jobs";
            referencedColumns: ["id", "business_id"];
          },
        ];
      };
      repair_balances: {
        Row: {
          balance_due: number | null;
          business_id: string | null;
          currency: Database["public"]["Enums"]["currency_code"] | null;
          estimate_amount: number | null;
          net_paid: number | null;
          payment_count: number | null;
          repair_job_id: string | null;
          total_paid: number | null;
          total_refunded: number | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "repair_jobs_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      repair_job_list: {
        Row: {
          business_id: string | null;
          currency: Database["public"]["Enums"]["currency_code"] | null;
          customer_id: string | null;
          customer_name: string | null;
          customer_phone: string | null;
          device_brand: string | null;
          device_id: string | null;
          device_model: string | null;
          device_type: Database["public"]["Enums"]["device_type"] | null;
          estimate_amount: number | null;
          id: string | null;
          promised_at: string | null;
          received_at: string | null;
          reference: string | null;
          reported_fault: string | null;
          status: Database["public"]["Enums"]["repair_status"] | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "repair_jobs_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "repair_jobs_customer_fkey";
            columns: ["customer_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id", "business_id"];
          },
          {
            foreignKeyName: "repair_jobs_device_fkey";
            columns: ["device_id", "customer_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "device_list";
            referencedColumns: ["id", "customer_id", "business_id"];
          },
          {
            foreignKeyName: "repair_jobs_device_fkey";
            columns: ["device_id", "customer_id", "business_id"];
            isOneToOne: false;
            referencedRelation: "devices";
            referencedColumns: ["id", "customer_id", "business_id"];
          },
        ];
      };
      supplier_request_list: {
        Row: {
          business_city: string | null;
          business_name: string | null;
          category_id: string | null;
          category_name: string | null;
          device_make: string | null;
          device_model: string | null;
          id: string | null;
          needed_by: string | null;
          part_name: string | null;
          preferred_condition:
            Database["public"]["Enums"]["part_condition"] | null;
          quantity: number | null;
          quote_currency: Database["public"]["Enums"]["currency_code"] | null;
          quote_id: string | null;
          quote_status:
            Database["public"]["Enums"]["supplier_quote_status"] | null;
          quote_total_price: number | null;
          quote_updated_at: string | null;
          received_at: string | null;
          reference: string | null;
          status: Database["public"]["Enums"]["parts_request_status"] | null;
          supplier_id: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "parts_request_recipients_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "parts_requests_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "parts_categories";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      accept_supplier_quote: {
        Args: { p_expected_revision: number; p_supplier_quote_id: string };
        Returns: undefined;
      };
      accept_team_invite: { Args: { p_token: string }; Returns: string };
      add_parts_request_recipients: {
        Args: { p_parts_request_id: string; p_supplier_ids: string[] };
        Returns: number;
      };
      business_report: {
        Args: { p_business_id: string; p_from: string; p_to: string };
        Returns: Json;
      };
      cancel_parts_request: {
        Args: { p_parts_request_id: string };
        Returns: undefined;
      };
      change_repair_status: {
        Args: {
          p_expected_status: Database["public"]["Enums"]["repair_status"];
          p_new_status: Database["public"]["Enums"]["repair_status"];
          p_note?: string;
          p_repair_job_id: string;
        };
        Returns: undefined;
      };
      claim_email_notifications: {
        Args: { p_limit?: number; p_repair_job_id?: string };
        Returns: {
          business_name: string;
          business_phone: string;
          device_brand: string;
          device_model: string;
          notification_id: string;
          recipient_email: string;
          recipient_name: string;
          reference: string;
          repair_job_id: string;
          to_status: Database["public"]["Enums"]["repair_status"];
        }[];
      };
      complete_pesepay_payment: {
        Args: { p_transaction_id: string };
        Returns: string;
      };
      confirm_payment_notice: {
        Args: { p_amount?: number; p_notice_id: string };
        Returns: string;
      };
      create_my_pesepay_transaction: {
        Args: { p_amount: number; p_repair_job_id: string };
        Returns: {
          amount: string;
          business_id: string;
          business_name: string;
          currency: Database["public"]["Enums"]["currency_code"];
          repair_reference: string;
          transaction_id: string;
        }[];
      };
      create_parts_request: {
        Args: {
          p_category_id: string;
          p_description?: string;
          p_device_make?: string;
          p_device_model?: string;
          p_needed_by?: string;
          p_part_name: string;
          p_preferred_condition?: Database["public"]["Enums"]["part_condition"];
          p_quantity?: number;
          p_repair_job_id?: string;
          p_request_key: string;
          p_supplier_ids: string[];
        };
        Returns: {
          already_existed: boolean;
          parts_request_id: string;
          parts_request_reference: string;
        }[];
      };
      create_pesepay_transaction_by_token: {
        Args: { p_amount: number; p_token: string };
        Returns: {
          amount: string;
          business_id: string;
          business_name: string;
          currency: Database["public"]["Enums"]["currency_code"];
          repair_reference: string;
          transaction_id: string;
        }[];
      };
      create_repair_intake: {
        Args: {
          p_currency?: Database["public"]["Enums"]["currency_code"];
          p_customer_email?: string;
          p_customer_full_name?: string;
          p_customer_id?: string;
          p_customer_phone?: string;
          p_device_brand?: string;
          p_device_colour?: string;
          p_device_id?: string;
          p_device_model?: string;
          p_device_serial_number?: string;
          p_device_type?: Database["public"]["Enums"]["device_type"];
          p_estimate_amount?: number;
          p_intake_condition?: string;
          p_intake_key: string;
          p_promised_at?: string;
          p_reported_fault: string;
        };
        Returns: {
          already_existed: boolean;
          repair_job_id: string;
          repair_reference: string;
        }[];
      };
      create_team_invite: {
        Args: Record<PropertyKey, never>;
        Returns: {
          expires_at: string;
          invite_id: string;
          invite_token: string;
        }[];
      };
      create_tracking_link: {
        Args: { p_repair_job_id: string };
        Returns: {
          link_expires_at: string;
          tracking_link_id: string;
          tracking_token: string;
        }[];
      };
      delete_payment_method: {
        Args: { p_method: Database["public"]["Enums"]["payment_method"] };
        Returns: undefined;
      };
      finish_email_notification: {
        Args: {
          p_error?: string;
          p_notification_id: string;
          p_permanent?: boolean;
          p_provider_message_id?: string;
          p_sent: boolean;
        };
        Returns: undefined;
      };
      get_my_repair: { Args: { p_repair_job_id: string }; Returns: Json };
      get_pesepay_credentials: {
        Args: { p_business_id: string };
        Returns: {
          encryption_key: string;
          integration_key: string;
        }[];
      };
      get_pesepay_settings: {
        Args: Record<PropertyKey, never>;
        Returns: {
          configured: boolean;
          enabled: boolean;
          key_hint: string;
          updated_at: string;
        }[];
      };
      get_pesepay_transaction: {
        Args: { p_transaction_id: string };
        Returns: {
          amount: string;
          business_id: string;
          business_name: string;
          created_at: string;
          currency: Database["public"]["Enums"]["currency_code"];
          id: string;
          payment_id: string;
          poll_url: string;
          reference_number: string;
          repair_job_id: string;
          repair_reference: string;
          status: string;
        }[];
      };
      get_repair_tracking: { Args: { p_token: string }; Returns: Json };
      get_team_invite: { Args: { p_token: string }; Returns: Json };
      list_my_repairs: {
        Args: Record<PropertyKey, never>;
        Returns: {
          balance_due: string;
          business_name: string;
          currency: Database["public"]["Enums"]["currency_code"];
          device_brand: string;
          device_model: string;
          device_type: Database["public"]["Enums"]["device_type"];
          linked_via: string;
          received_at: string;
          reference: string;
          repair_job_id: string;
          status: Database["public"]["Enums"]["repair_status"];
          updated_at: string;
        }[];
      };
      list_parts_suppliers: {
        Args: { p_category_id: string };
        Returns: {
          city: string;
          delivers_nationwide: boolean;
          name: string;
          supplier_id: string;
        }[];
      };
      list_repair_followers: {
        Args: { p_repair_job_id: string };
        Returns: {
          full_name: string;
          linked_at: string;
          linked_via: string;
          user_id: string;
        }[];
      };
      list_team_members: {
        Args: Record<PropertyKey, never>;
        Returns: {
          email: string;
          full_name: string;
          joined_at: string;
          role: Database["public"]["Enums"]["member_role"];
          user_id: string;
        }[];
      };
      mark_my_updates_seen: {
        Args: { p_repair_job_id: string };
        Returns: number;
      };
      mark_updates_seen_by_token: {
        Args: { p_token: string };
        Returns: number;
      };
      record_payment: {
        Args: {
          p_amount: number;
          p_kind: Database["public"]["Enums"]["payment_kind"];
          p_method: Database["public"]["Enums"]["payment_method"];
          p_notes?: string;
          p_payment_key: string;
          p_reference?: string;
          p_repair_job_id: string;
        };
        Returns: {
          already_existed: boolean;
          payment_id: string;
        }[];
      };
      register_business: {
        Args: {
          p_address?: string;
          p_city: string;
          p_email?: string;
          p_name: string;
          p_phone: string;
        };
        Returns: string;
      };
      register_customer_account: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      register_supplier: {
        Args: {
          p_address?: string;
          p_city: string;
          p_contact_person?: string;
          p_email?: string;
          p_name: string;
          p_phone: string;
        };
        Returns: string;
      };
      reject_payment_notice: {
        Args: { p_notice_id: string; p_reason: string };
        Returns: undefined;
      };
      remove_my_repair: {
        Args: { p_repair_job_id: string };
        Returns: undefined;
      };
      remove_repair_follower: {
        Args: { p_repair_job_id: string; p_user_id: string };
        Returns: undefined;
      };
      remove_team_member: { Args: { p_user_id: string }; Returns: undefined };
      repair_activity_stamp: {
        Args: { p_repair_job_id: string };
        Returns: string;
      };
      revoke_team_invite: { Args: { p_invite_id: string }; Returns: undefined };
      revoke_tracking_link: {
        Args: { p_tracking_link_id: string };
        Returns: undefined;
      };
      save_payment_method: {
        Args: {
          p_account_name: string;
          p_account_number: string;
          p_bank_name?: string;
          p_branch?: string;
          p_instructions?: string;
          p_method: Database["public"]["Enums"]["payment_method"];
        };
        Returns: undefined;
      };
      save_pesepay_settings: {
        Args: {
          p_enabled: boolean;
          p_encryption_key?: string;
          p_integration_key?: string;
        };
        Returns: undefined;
      };
      save_repair_from_link: { Args: { p_token: string }; Returns: string };
      set_repair_deposit: {
        Args: { p_amount: number; p_repair_job_id: string };
        Returns: undefined;
      };
      submit_my_payment_notice: {
        Args: {
          p_amount: number;
          p_method: Database["public"]["Enums"]["payment_method"];
          p_note?: string;
          p_reference?: string;
          p_repair_job_id: string;
        };
        Returns: string;
      };
      submit_payment_notice_by_token: {
        Args: {
          p_amount: number;
          p_method: Database["public"]["Enums"]["payment_method"];
          p_note?: string;
          p_reference?: string;
          p_token: string;
        };
        Returns: string;
      };
      submit_supplier_quote: {
        Args: {
          p_available_in_days?: number;
          p_currency?: Database["public"]["Enums"]["currency_code"];
          p_notes?: string;
          p_part_condition: Database["public"]["Enums"]["part_condition"];
          p_parts_request_id: string;
          p_quantity: number;
          p_unit_price: number;
          p_warranty_days?: number;
        };
        Returns: {
          quote_revision: number;
          supplier_quote_id: string;
        }[];
      };
      supplier_report: {
        Args: { p_from: string; p_supplier_id: string; p_to: string };
        Returns: Json;
      };
      update_pesepay_transaction: {
        Args: {
          p_failure_reason?: string;
          p_poll_url?: string;
          p_reference_number?: string;
          p_status: string;
          p_transaction_id: string;
        };
        Returns: undefined;
      };
      update_supplier_profile: {
        Args: {
          p_address?: string;
          p_category_ids: string[];
          p_city: string;
          p_contact_person?: string;
          p_delivers_nationwide: boolean;
          p_email?: string;
          p_name: string;
          p_phone: string;
        };
        Returns: undefined;
      };
      void_payment: {
        Args: { p_payment_id: string; p_reason: string };
        Returns: undefined;
      };
      withdraw_supplier_quote: {
        Args: { p_supplier_quote_id: string };
        Returns: undefined;
      };
    };
    Enums: {
      currency_code: "USD" | "ZWG";
      device_type:
        "phone" | "tablet" | "laptop" | "desktop" | "smartwatch" | "other";
      email_notification_status:
        "pending" | "sending" | "sent" | "failed" | "skipped";
      member_role: "owner" | "staff";
      part_condition:
        "new_original" | "new_compatible" | "refurbished" | "used";
      parts_request_status: "open" | "accepted" | "cancelled";
      payment_kind: "deposit" | "payment" | "refund";
      payment_method:
        | "cash"
        | "ecocash"
        | "onemoney"
        | "innbucks"
        | "zipit"
        | "card"
        | "bank_transfer"
        | "other"
        | "omari"
        | "pesepay";
      repair_status:
        | "received"
        | "diagnosing"
        | "awaiting_approval"
        | "awaiting_parts"
        | "in_repair"
        | "ready_for_collection"
        | "collected"
        | "cancelled";
      repair_visibility: "internal" | "customer";
      supplier_quote_status:
        "submitted" | "withdrawn" | "accepted" | "not_selected";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      currency_code: ["USD", "ZWG"],
      device_type: [
        "phone",
        "tablet",
        "laptop",
        "desktop",
        "smartwatch",
        "other",
      ],
      email_notification_status: [
        "pending",
        "sending",
        "sent",
        "failed",
        "skipped",
      ],
      member_role: ["owner", "staff"],
      part_condition: ["new_original", "new_compatible", "refurbished", "used"],
      parts_request_status: ["open", "accepted", "cancelled"],
      payment_kind: ["deposit", "payment", "refund"],
      payment_method: [
        "cash",
        "ecocash",
        "onemoney",
        "innbucks",
        "zipit",
        "card",
        "bank_transfer",
        "other",
        "omari",
        "pesepay",
      ],
      repair_status: [
        "received",
        "diagnosing",
        "awaiting_approval",
        "awaiting_parts",
        "in_repair",
        "ready_for_collection",
        "collected",
        "cancelled",
      ],
      repair_visibility: ["internal", "customer"],
      supplier_quote_status: [
        "submitted",
        "withdrawn",
        "accepted",
        "not_selected",
      ],
    },
  },
} as const;

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      companies: {
        Row: {
          id: string;
          name: string;
          legal_name: string | null;
          tva_number: string | null;
          address: string | null;
          postal_code: string | null;
          city: string | null;
          country: string;
          phone: string | null;
          email: string | null;
          website: string | null;
          iban: string | null;
          bic: string | null;
          logo_url: string | null;
          default_tva_rate: number;
          default_payment_terms: number;
          default_devis_validity: number;
          settings: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          legal_name?: string | null;
          tva_number?: string | null;
          address?: string | null;
          postal_code?: string | null;
          city?: string | null;
          country?: string;
          phone?: string | null;
          email?: string | null;
          website?: string | null;
          iban?: string | null;
          bic?: string | null;
          logo_url?: string | null;
          default_tva_rate?: number;
          default_payment_terms?: number;
          default_devis_validity?: number;
          settings?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          legal_name?: string | null;
          tva_number?: string | null;
          address?: string | null;
          postal_code?: string | null;
          city?: string | null;
          country?: string;
          phone?: string | null;
          email?: string | null;
          website?: string | null;
          iban?: string | null;
          bic?: string | null;
          logo_url?: string | null;
          default_tva_rate?: number;
          default_payment_terms?: number;
          default_devis_validity?: number;
          settings?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_profiles: {
        Row: {
          id: string;
          company_id: string;
          first_name: string;
          last_name: string;
          email: string;
          phone: string | null;
          role: string;
          avatar_url: string | null;
          is_active: boolean;
          settings: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          company_id: string;
          first_name: string;
          last_name: string;
          email: string;
          phone?: string | null;
          role?: string;
          avatar_url?: string | null;
          is_active?: boolean;
          settings?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          company_id?: string;
          first_name?: string;
          last_name?: string;
          email?: string;
          phone?: string | null;
          role?: string;
          avatar_url?: string | null;
          is_active?: boolean;
          settings?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      clients: {
        Row: {
          id: string;
          company_id: string;
          first_name: string;
          last_name: string;
          company_name: string | null;
          email: string | null;
          phone: string | null;
          mobile: string | null;
          address: string | null;
          postal_code: string | null;
          city: string | null;
          country: string;
          tva_number: string | null;
          status: string;
          pipeline_stage: string;
          source: string | null;
          assigned_to: string | null;
          tags: string[];
          notes: string | null;
          total_revenue: number;
          total_projects: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          first_name: string;
          last_name: string;
          company_name?: string | null;
          email?: string | null;
          phone?: string | null;
          mobile?: string | null;
          address?: string | null;
          postal_code?: string | null;
          city?: string | null;
          country?: string;
          tva_number?: string | null;
          status?: string;
          pipeline_stage?: string;
          source?: string | null;
          assigned_to?: string | null;
          tags?: string[];
          notes?: string | null;
          total_revenue?: number;
          total_projects?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          first_name?: string;
          last_name?: string;
          company_name?: string | null;
          email?: string | null;
          phone?: string | null;
          mobile?: string | null;
          address?: string | null;
          postal_code?: string | null;
          city?: string | null;
          country?: string;
          tva_number?: string | null;
          status?: string;
          pipeline_stage?: string;
          source?: string | null;
          assigned_to?: string | null;
          tags?: string[];
          notes?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      client_interactions: {
        Row: {
          id: string;
          company_id: string;
          client_id: string;
          user_id: string | null;
          type: string;
          subject: string;
          description: string | null;
          date: string;
          duration: number | null;
          outcome: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          client_id: string;
          user_id?: string | null;
          type: string;
          subject: string;
          description?: string | null;
          date?: string;
          duration?: number | null;
          outcome?: string | null;
          created_at?: string;
        };
        Update: {
          type?: string;
          subject?: string;
          description?: string | null;
          date?: string;
          duration?: number | null;
          outcome?: string | null;
        };
        Relationships: [];
      };
      projects: {
        Row: {
          id: string;
          company_id: string;
          client_id: string | null;
          name: string;
          description: string | null;
          address: string | null;
          postal_code: string | null;
          city: string | null;
          status: string;
          priority: string;
          start_date: string | null;
          end_date: string | null;
          actual_end_date: string | null;
          budget: number;
          spent: number;
          progress: number;
          team_members: string[];
          cover_photo_url: string | null;
          settings: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          client_id?: string | null;
          name: string;
          description?: string | null;
          address?: string | null;
          postal_code?: string | null;
          city?: string | null;
          status?: string;
          priority?: string;
          start_date?: string | null;
          end_date?: string | null;
          budget?: number;
          spent?: number;
          progress?: number;
          team_members?: string[];
          cover_photo_url?: string | null;
          settings?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          description?: string | null;
          client_id?: string | null;
          address?: string | null;
          postal_code?: string | null;
          city?: string | null;
          status?: string;
          priority?: string;
          start_date?: string | null;
          end_date?: string | null;
          actual_end_date?: string | null;
          budget?: number;
          spent?: number;
          progress?: number;
          team_members?: string[];
          cover_photo_url?: string | null;
          settings?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      project_phases: {
        Row: {
          id: string;
          project_id: string;
          name: string;
          description: string | null;
          order_index: number;
          status: string;
          start_date: string | null;
          end_date: string | null;
          progress: number;
          budget: number;
          spent: number;
          metre: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          name: string;
          description?: string | null;
          order_index?: number;
          status?: string;
          start_date?: string | null;
          end_date?: string | null;
          progress?: number;
          budget?: number;
          spent?: number;
          metre?: Json;
        };
        Update: {
          name?: string;
          description?: string | null;
          order_index?: number;
          status?: string;
          start_date?: string | null;
          end_date?: string | null;
          progress?: number;
          budget?: number;
          spent?: number;
          metre?: Json;
        };
        Relationships: [];
      };
      tasks: {
        Row: {
          id: string;
          company_id: string;
          project_id: string | null;
          phase_id: string | null;
          assigned_to: string | null;
          title: string;
          description: string | null;
          status: string;
          priority: string;
          due_date: string | null;
          completed_at: string | null;
          order_index: number;
          tags: string[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          project_id?: string | null;
          phase_id?: string | null;
          assigned_to?: string | null;
          title: string;
          description?: string | null;
          status?: string;
          priority?: string;
          due_date?: string | null;
          order_index?: number;
          tags?: string[];
        };
        Update: {
          title?: string;
          description?: string | null;
          project_id?: string | null;
          phase_id?: string | null;
          assigned_to?: string | null;
          status?: string;
          priority?: string;
          due_date?: string | null;
          completed_at?: string | null;
          order_index?: number;
          tags?: string[];
        };
        Relationships: [];
      };
      devis: {
        Row: {
          id: string;
          company_id: string;
          client_id: string | null;
          project_id: string | null;
          reference: string;
          subject: string;
          description: string | null;
          status: string;
          issue_date: string;
          validity_date: string | null;
          subtotal: number;
          discount_percent: number;
          discount_amount: number;
          tva_rate: number;
          tva_amount: number;
          total_ttc: number;
          notes: string | null;
          conditions: string | null;
          internal_notes: string | null;
          pdf_url: string | null;
          sent_at: string | null;
          accepted_at: string | null;
          refused_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          client_id?: string | null;
          project_id?: string | null;
          reference: string;
          subject: string;
          description?: string | null;
          status?: string;
          issue_date?: string;
          validity_date?: string | null;
          subtotal?: number;
          discount_percent?: number;
          discount_amount?: number;
          tva_rate?: number;
          tva_amount?: number;
          total_ttc?: number;
          notes?: string | null;
          conditions?: string | null;
          internal_notes?: string | null;
          pdf_url?: string | null;
          created_by?: string | null;
        };
        Update: {
          client_id?: string | null;
          project_id?: string | null;
          subject?: string;
          description?: string | null;
          status?: string;
          validity_date?: string | null;
          subtotal?: number;
          discount_percent?: number;
          discount_amount?: number;
          tva_rate?: number;
          tva_amount?: number;
          total_ttc?: number;
          notes?: string | null;
          conditions?: string | null;
          internal_notes?: string | null;
          pdf_url?: string | null;
          sent_at?: string | null;
          accepted_at?: string | null;
          refused_at?: string | null;
        };
        Relationships: [];
      };
      devis_items: {
        Row: {
          id: string;
          devis_id: string;
          position: number;
          category: string | null;
          description: string;
          quantity: number;
          unit: string;
          unit_price: number;
          tva_rate: number;
          total: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          devis_id: string;
          position?: number;
          category?: string | null;
          description: string;
          quantity?: number;
          unit?: string;
          unit_price?: number;
          tva_rate?: number;
        };
        Update: {
          position?: number;
          category?: string | null;
          description?: string;
          quantity?: number;
          unit?: string;
          unit_price?: number;
          tva_rate?: number;
        };
        Relationships: [];
      };
      factures: {
        Row: {
          id: string;
          company_id: string;
          client_id: string | null;
          devis_id: string | null;
          project_id: string | null;
          reference: string;
          type: string;
          subject: string;
          description: string | null;
          status: string;
          architect_required: boolean;
          architect_status: string;
          architect_validated_at: string | null;
          architect_validated_by: string | null;
          architect_comment: string | null;
          architect_portal_id: string | null;
          issue_date: string;
          due_date: string | null;
          subtotal: number;
          discount_percent: number;
          discount_amount: number;
          tva_rate: number;
          tva_amount: number;
          total_ttc: number;
          amount_paid: number;
          amount_remaining: number;
          structured_communication: string | null;
          notes: string | null;
          conditions: string | null;
          internal_notes: string | null;
          pdf_url: string | null;
          sent_at: string | null;
          paid_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          client_id?: string | null;
          devis_id?: string | null;
          project_id?: string | null;
          reference: string;
          type?: string;
          subject: string;
          description?: string | null;
          status?: string;
          architect_required?: boolean;
          architect_status?: string;
          architect_validated_at?: string | null;
          architect_validated_by?: string | null;
          architect_comment?: string | null;
          architect_portal_id?: string | null;
          issue_date?: string;
          due_date?: string | null;
          subtotal?: number;
          discount_percent?: number;
          discount_amount?: number;
          tva_rate?: number;
          tva_amount?: number;
          total_ttc?: number;
          amount_paid?: number;
          amount_remaining?: number;
          structured_communication?: string | null;
          notes?: string | null;
          conditions?: string | null;
          internal_notes?: string | null;
          pdf_url?: string | null;
          created_by?: string | null;
        };
        Update: {
          client_id?: string | null;
          devis_id?: string | null;
          project_id?: string | null;
          type?: string;
          subject?: string;
          description?: string | null;
          status?: string;
          architect_required?: boolean;
          architect_status?: string;
          architect_validated_at?: string | null;
          architect_validated_by?: string | null;
          architect_comment?: string | null;
          architect_portal_id?: string | null;
          due_date?: string | null;
          subtotal?: number;
          discount_percent?: number;
          discount_amount?: number;
          tva_rate?: number;
          tva_amount?: number;
          total_ttc?: number;
          amount_paid?: number;
          amount_remaining?: number;
          notes?: string | null;
          conditions?: string | null;
          internal_notes?: string | null;
          pdf_url?: string | null;
          sent_at?: string | null;
          paid_at?: string | null;
        };
        Relationships: [];
      };
      facture_items: {
        Row: {
          id: string;
          facture_id: string;
          position: number;
          category: string | null;
          description: string;
          quantity: number;
          unit: string;
          unit_price: number;
          tva_rate: number;
          total: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          facture_id: string;
          position?: number;
          category?: string | null;
          description: string;
          quantity?: number;
          unit?: string;
          unit_price?: number;
          tva_rate?: number;
        };
        Update: {
          position?: number;
          category?: string | null;
          description?: string;
          quantity?: number;
          unit?: string;
          unit_price?: number;
          tva_rate?: number;
        };
        Relationships: [];
      };
      payments: {
        Row: {
          id: string;
          company_id: string;
          facture_id: string;
          amount: number;
          date: string;
          method: string | null;
          reference: string | null;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          facture_id: string;
          amount: number;
          date?: string;
          method?: string | null;
          reference?: string | null;
          notes?: string | null;
        };
        Update: {
          amount?: number;
          date?: string;
          method?: string | null;
          reference?: string | null;
          notes?: string | null;
        };
        Relationships: [];
      };
      events: {
        Row: {
          id: string;
          company_id: string;
          project_id: string | null;
          title: string;
          description: string | null;
          type: string;
          start_time: string;
          end_time: string;
          all_day: boolean;
          location: string | null;
          color: string;
          assignees: string[];
          reminder_minutes: number | null;
          recurrence: Json | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          project_id?: string | null;
          title: string;
          description?: string | null;
          type?: string;
          start_time: string;
          end_time: string;
          all_day?: boolean;
          location?: string | null;
          color?: string;
          assignees?: string[];
          reminder_minutes?: number | null;
          recurrence?: Json | null;
          created_by?: string | null;
        };
        Update: {
          title?: string;
          description?: string | null;
          project_id?: string | null;
          type?: string;
          start_time?: string;
          end_time?: string;
          all_day?: boolean;
          location?: string | null;
          color?: string;
          assignees?: string[];
          reminder_minutes?: number | null;
          recurrence?: Json | null;
        };
        Relationships: [];
      };
      folders: {
        Row: {
          id: string;
          company_id: string;
          project_id: string | null;
          parent_id: string | null;
          name: string;
          color: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          project_id?: string | null;
          parent_id?: string | null;
          name: string;
          color?: string | null;
          created_by?: string | null;
        };
        Update: {
          name?: string;
          parent_id?: string | null;
          color?: string | null;
        };
        Relationships: [];
      };
      documents: {
        Row: {
          id: string;
          company_id: string;
          folder_id: string | null;
          project_id: string | null;
          name: string;
          file_path: string;
          file_url: string | null;
          file_size: number;
          mime_type: string | null;
          category: string | null;
          description: string | null;
          tags: string[];
          version: number;
          previous_version_id: string | null;
          uploaded_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          folder_id?: string | null;
          project_id?: string | null;
          name: string;
          file_path: string;
          file_url?: string | null;
          file_size?: number;
          mime_type?: string | null;
          category?: string | null;
          description?: string | null;
          tags?: string[];
          version?: number;
          previous_version_id?: string | null;
          uploaded_by?: string | null;
        };
        Update: {
          name?: string;
          folder_id?: string | null;
          category?: string | null;
          description?: string | null;
          tags?: string[];
        };
        Relationships: [];
      };
      ai_conversations: {
        Row: {
          id: string;
          company_id: string;
          user_id: string;
          title: string | null;
          type: string;
          project_id: string | null;
          metadata: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          user_id: string;
          title?: string | null;
          type?: string;
          project_id?: string | null;
          metadata?: Json;
        };
        Update: {
          title?: string | null;
          type?: string;
          project_id?: string | null;
          metadata?: Json;
        };
        Relationships: [];
      };
      ai_messages: {
        Row: {
          id: string;
          conversation_id: string;
          role: string;
          content: string;
          attachments: Json;
          tokens_used: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          role: string;
          content: string;
          attachments?: Json;
          tokens_used?: number | null;
        };
        Update: {
          content?: string;
          attachments?: Json;
          tokens_used?: number | null;
        };
        Relationships: [];
      };
      client_portals: {
        Row: {
          id: string;
          company_id: string;
          client_id: string;
          project_id: string | null;
          access_token: string;
          status: string;
          last_visited_at: string | null;
          visit_count: number;
          settings: Json;
          expires_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          client_id: string;
          project_id?: string | null;
          access_token?: string;
          status?: string;
          settings?: Json;
          expires_at?: string | null;
        };
        Update: {
          status?: string;
          last_visited_at?: string | null;
          visit_count?: number;
          settings?: Json;
          expires_at?: string | null;
        };
        Relationships: [];
      };
      portal_messages: {
        Row: {
          id: string;
          portal_id: string;
          sender_type: string;
          sender_name: string | null;
          content: string;
          is_read: boolean;
          attachments: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          portal_id: string;
          sender_type: string;
          sender_name?: string | null;
          content: string;
          is_read?: boolean;
          attachments?: Json;
        };
        Update: {
          is_read?: boolean;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          company_id: string;
          user_id: string;
          type: string;
          title: string;
          message: string | null;
          link: string | null;
          data: Json;
          is_read: boolean;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          user_id: string;
          type: string;
          title: string;
          message?: string | null;
          link?: string | null;
          data?: Json;
          is_read?: boolean;
        };
        Update: {
          is_read?: boolean;
          read_at?: string | null;
        };
        Relationships: [];
      };
      website_pages: {
        Row: {
          id: string;
          company_id: string;
          slug: string;
          title: string;
          content: Json;
          meta_title: string | null;
          meta_description: string | null;
          status: string;
          order_index: number;
          views: number;
          last_edited_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          slug: string;
          title: string;
          content?: Json;
          meta_title?: string | null;
          meta_description?: string | null;
          status?: string;
          order_index?: number;
        };
        Update: {
          slug?: string;
          title?: string;
          content?: Json;
          meta_title?: string | null;
          meta_description?: string | null;
          status?: string;
          order_index?: number;
          views?: number;
        };
        Relationships: [];
      };
      website_leads: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          email: string | null;
          phone: string | null;
          message: string | null;
          source_page: string | null;
          status: string;
          converted_client_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          email?: string | null;
          phone?: string | null;
          message?: string | null;
          source_page?: string | null;
          status?: string;
          converted_client_id?: string | null;
        };
        Update: {
          status?: string;
          converted_client_id?: string | null;
        };
        Relationships: [];
      };
      reports: {
        Row: {
          id: string;
          company_id: string;
          project_id: string | null;
          title: string;
          type: string;
          content: Json;
          pdf_url: string | null;
          generated_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          project_id?: string | null;
          title: string;
          type: string;
          content?: Json;
          pdf_url?: string | null;
          generated_by?: string | null;
        };
        Update: {
          title?: string;
          type?: string;
          content?: Json;
          pdf_url?: string | null;
        };
        Relationships: [];
      };
      email_templates: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          type: string;
          subject: string;
          body_html: string;
          variables: string[];
          is_default: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          type: string;
          subject: string;
          body_html: string;
          variables?: string[];
          is_default?: boolean;
        };
        Update: {
          name?: string;
          type?: string;
          subject?: string;
          body_html?: string;
          variables?: string[];
          is_default?: boolean;
        };
        Relationships: [];
      };
      suppliers: {
        Row: {
          id: string;
          company_id: string;
          name: string;
          contact_name: string | null;
          email: string | null;
          phone: string | null;
          address: string | null;
          postal_code: string | null;
          city: string | null;
          tva_number: string | null;
          category: string | null;
          notes: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          name: string;
          contact_name?: string | null;
          email?: string | null;
          phone?: string | null;
          address?: string | null;
          postal_code?: string | null;
          city?: string | null;
          tva_number?: string | null;
          category?: string | null;
          notes?: string | null;
          is_active?: boolean;
        };
        Update: {
          name?: string;
          contact_name?: string | null;
          email?: string | null;
          phone?: string | null;
          address?: string | null;
          postal_code?: string | null;
          city?: string | null;
          tva_number?: string | null;
          category?: string | null;
          notes?: string | null;
          is_active?: boolean;
        };
        Relationships: [];
      };
      subcontractor_consultations: {
        Row: {
          id: string;
          company_id: string;
          project_id: string;
          lot_id: string;
          title: string;
          message: string | null;
          status: string;
          due_date: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          project_id: string;
          lot_id: string;
          title: string;
          message?: string | null;
          status?: string;
          due_date?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          project_id?: string;
          lot_id?: string;
          title?: string;
          message?: string | null;
          status?: string;
          due_date?: string | null;
          created_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      subcontractor_consultation_documents: {
        Row: {
          id: string;
          consultation_id: string;
          document_id: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          consultation_id: string;
          document_id: string;
          created_at?: string;
        };
        Update: {};
        Relationships: [];
      };
      subcontractor_invitations: {
        Row: {
          id: string;
          company_id: string;
          consultation_id: string;
          supplier_id: string;
          access_token: string;
          status: string;
          sent_at: string | null;
          last_visited_at: string | null;
          response_submitted_at: string | null;
          expires_at: string | null;
          settings: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          consultation_id: string;
          supplier_id: string;
          access_token?: string;
          status?: string;
          sent_at?: string | null;
          last_visited_at?: string | null;
          response_submitted_at?: string | null;
          expires_at?: string | null;
          settings?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: string;
          sent_at?: string | null;
          last_visited_at?: string | null;
          response_submitted_at?: string | null;
          expires_at?: string | null;
          settings?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      subcontractor_offers: {
        Row: {
          id: string;
          company_id: string;
          consultation_id: string;
          invitation_id: string;
          supplier_id: string;
          project_id: string;
          lot_id: string;
          document_id: string | null;
          currency: string;
          amount_ht: number | null;
          amount_tva: number | null;
          amount_ttc: number | null;
          notes: string | null;
          ai_summary: string | null;
          ai_extracted: Json;
          status: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          consultation_id: string;
          invitation_id: string;
          supplier_id: string;
          project_id: string;
          lot_id: string;
          document_id?: string | null;
          currency?: string;
          amount_ht?: number | null;
          amount_tva?: number | null;
          amount_ttc?: number | null;
          notes?: string | null;
          ai_summary?: string | null;
          ai_extracted?: Json;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          document_id?: string | null;
          currency?: string;
          amount_ht?: number | null;
          amount_tva?: number | null;
          amount_ttc?: number | null;
          notes?: string | null;
          ai_summary?: string | null;
          ai_extracted?: Json;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      subcontractor_messages: {
        Row: {
          id: string;
          company_id: string;
          consultation_id: string;
          invitation_id: string;
          sender_type: string;
          sender_name: string | null;
          content: string;
          is_read: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          consultation_id: string;
          invitation_id: string;
          sender_type: string;
          sender_name?: string | null;
          content: string;
          is_read?: boolean;
          created_at?: string;
        };
        Update: {
          is_read?: boolean;
        };
        Relationships: [];
      };
      architect_portals: {
        Row: {
          id: string;
          company_id: string;
          project_id: string | null;
          architect_name: string | null;
          email: string | null;
          access_token: string;
          status: string;
          last_visited_at: string | null;
          visit_count: number;
          settings: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          project_id?: string | null;
          architect_name?: string | null;
          email?: string | null;
          access_token?: string;
          status?: string;
          last_visited_at?: string | null;
          visit_count?: number;
          settings?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          project_id?: string | null;
          architect_name?: string | null;
          email?: string | null;
          status?: string;
          last_visited_at?: string | null;
          visit_count?: number;
          settings?: Json;
          updated_at?: string;
        };
        Relationships: [];
      };
      architect_validations: {
        Row: {
          id: string;
          company_id: string;
          project_id: string | null;
          facture_id: string | null;
          portal_id: string | null;
          status: string;
          comment: string | null;
          validated_by: string | null;
          validated_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          project_id?: string | null;
          facture_id?: string | null;
          portal_id?: string | null;
          status: string;
          comment?: string | null;
          validated_by?: string | null;
          validated_at?: string;
          created_at?: string;
        };
        Update: {};
        Relationships: [];
      };
      peppol_transmissions: {
        Row: {
          id: string;
          company_id: string;
          facture_id: string;
          provider: string;
          status: string;
          xml_path: string | null;
          xml_url: string | null;
          message_id: string | null;
          request_payload: Json;
          response_payload: Json;
          error_message: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          company_id: string;
          facture_id: string;
          provider?: string;
          status?: string;
          xml_path?: string | null;
          xml_url?: string | null;
          message_id?: string | null;
          request_payload?: Json;
          response_payload?: Json;
          error_message?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          provider?: string;
          status?: string;
          xml_path?: string | null;
          xml_url?: string | null;
          message_id?: string | null;
          request_payload?: Json;
          response_payload?: Json;
          error_message?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      reference_sequences: {
        Row: {
          id: string;
          company_id: string;
          type: string;
          year: number;
          last_number: number;
        };
        Insert: {
          id?: string;
          company_id: string;
          type: string;
          year: number;
          last_number?: number;
        };
        Update: {
          last_number?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      get_user_company_id: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      generate_reference: {
        Args: { p_company_id: string; p_type: string };
        Returns: string;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}

// Convenience type aliases
export type Company = Database["public"]["Tables"]["companies"]["Row"];
export type CompanyInsert = Database["public"]["Tables"]["companies"]["Insert"];
export type CompanyUpdate = Database["public"]["Tables"]["companies"]["Update"];

export type UserProfile = Database["public"]["Tables"]["user_profiles"]["Row"];
export type UserProfileInsert = Database["public"]["Tables"]["user_profiles"]["Insert"];
export type UserProfileUpdate = Database["public"]["Tables"]["user_profiles"]["Update"];

export type Client = Database["public"]["Tables"]["clients"]["Row"];
export type ClientInsert = Database["public"]["Tables"]["clients"]["Insert"];
export type ClientUpdate = Database["public"]["Tables"]["clients"]["Update"];

export type ClientInteraction = Database["public"]["Tables"]["client_interactions"]["Row"];
export type ClientInteractionInsert = Database["public"]["Tables"]["client_interactions"]["Insert"];

export type Project = Database["public"]["Tables"]["projects"]["Row"];
export type ProjectInsert = Database["public"]["Tables"]["projects"]["Insert"];
export type ProjectUpdate = Database["public"]["Tables"]["projects"]["Update"];

export type ProjectPhase = Database["public"]["Tables"]["project_phases"]["Row"];
export type Task = Database["public"]["Tables"]["tasks"]["Row"];
export type TaskInsert = Database["public"]["Tables"]["tasks"]["Insert"];
export type TaskUpdate = Database["public"]["Tables"]["tasks"]["Update"];

export type Devis = Database["public"]["Tables"]["devis"]["Row"];
export type DevisInsert = Database["public"]["Tables"]["devis"]["Insert"];
export type DevisUpdate = Database["public"]["Tables"]["devis"]["Update"];

export type DevisItem = Database["public"]["Tables"]["devis_items"]["Row"];
export type DevisItemInsert = Database["public"]["Tables"]["devis_items"]["Insert"];

export type Facture = Database["public"]["Tables"]["factures"]["Row"];
export type FactureInsert = Database["public"]["Tables"]["factures"]["Insert"];
export type FactureUpdate = Database["public"]["Tables"]["factures"]["Update"];

export type FactureItem = Database["public"]["Tables"]["facture_items"]["Row"];
export type Payment = Database["public"]["Tables"]["payments"]["Row"];
export type PaymentInsert = Database["public"]["Tables"]["payments"]["Insert"];

export type Event = Database["public"]["Tables"]["events"]["Row"];
export type EventInsert = Database["public"]["Tables"]["events"]["Insert"];
export type EventUpdate = Database["public"]["Tables"]["events"]["Update"];

export type Folder = Database["public"]["Tables"]["folders"]["Row"];
export type Document = Database["public"]["Tables"]["documents"]["Row"];
export type DocumentInsert = Database["public"]["Tables"]["documents"]["Insert"];

export type AIConversation = Database["public"]["Tables"]["ai_conversations"]["Row"];
export type AIMessage = Database["public"]["Tables"]["ai_messages"]["Row"];

export type ClientPortal = Database["public"]["Tables"]["client_portals"]["Row"];
export type PortalMessage = Database["public"]["Tables"]["portal_messages"]["Row"];

export type Notification = Database["public"]["Tables"]["notifications"]["Row"];
export type NotificationInsert = Database["public"]["Tables"]["notifications"]["Insert"];

export type WebsitePage = Database["public"]["Tables"]["website_pages"]["Row"];
export type WebsiteLead = Database["public"]["Tables"]["website_leads"]["Row"];
export type Report = Database["public"]["Tables"]["reports"]["Row"];
export type EmailTemplate = Database["public"]["Tables"]["email_templates"]["Row"];
export type Supplier = Database["public"]["Tables"]["suppliers"]["Row"];

export type SubcontractorConsultation = Database["public"]["Tables"]["subcontractor_consultations"]["Row"];
export type SubcontractorConsultationDocument = Database["public"]["Tables"]["subcontractor_consultation_documents"]["Row"];
export type SubcontractorInvitation = Database["public"]["Tables"]["subcontractor_invitations"]["Row"];
export type SubcontractorOffer = Database["public"]["Tables"]["subcontractor_offers"]["Row"];
export type SubcontractorMessage = Database["public"]["Tables"]["subcontractor_messages"]["Row"];

export type ArchitectPortal = Database["public"]["Tables"]["architect_portals"]["Row"];
export type ArchitectValidation = Database["public"]["Tables"]["architect_validations"]["Row"];

export type PeppolTransmission = Database["public"]["Tables"]["peppol_transmissions"]["Row"];

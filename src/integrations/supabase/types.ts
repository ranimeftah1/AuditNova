export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      activity_log: {
        Row: {
          action: string;
          actor_id: string | null;
          changes: Json | null;
          created_at: string;
          entity: string;
          entity_id: string | null;
          hash: string | null;
          id: string;
          owner_id: string;
          seq: number | null;
          summary: string | null;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          changes?: Json | null;
          created_at?: string;
          entity: string;
          entity_id?: string | null;
          hash?: string | null;
          id?: string;
          owner_id: string;
          seq?: number | null;
          summary?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          changes?: Json | null;
          created_at?: string;
          entity?: string;
          entity_id?: string | null;
          hash?: string | null;
          id?: string;
          owner_id?: string;
          seq?: number | null;
          summary?: string | null;
        };
        Relationships: [];
      };
      assistant_usage: {
        Row: {
          day: string;
          used: number;
          user_id: string;
        };
        Insert: {
          day: string;
          used?: number;
          user_id: string;
        };
        Update: {
          day?: string;
          used?: number;
          user_id?: string;
        };
        Relationships: [];
      };
      audit_reports: {
        Row: {
          created_at: string;
          findings: Json | null;
          id: string;
          period_label: string | null;
          score: number | null;
          summary: string | null;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          findings?: Json | null;
          id?: string;
          period_label?: string | null;
          score?: number | null;
          summary?: string | null;
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          findings?: Json | null;
          id?: string;
          period_label?: string | null;
          score?: number | null;
          summary?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      cde_works: {
        Row: {
          id: string;
          module: string;
          payload: Json;
          project_title: string;
          report: Json;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          id?: string;
          module: string;
          payload?: Json;
          project_title?: string;
          report?: Json;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          id?: string;
          module?: string;
          payload?: Json;
          project_title?: string;
          report?: Json;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      chat_messages: {
        Row: {
          created_at: string;
          id: string;
          parts: Json;
          role: string;
          thread_id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          parts?: Json;
          role: string;
          thread_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          parts?: Json;
          role?: string;
          thread_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chat_messages_thread_id_fkey";
            columns: ["thread_id"];
            isOneToOne: false;
            referencedRelation: "chat_threads";
            referencedColumns: ["id"];
          },
        ];
      };
      chat_threads: {
        Row: {
          created_at: string;
          id: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          title?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      client_access: {
        Row: {
          accepted_at: string | null;
          created_at: string;
          enterprise_id: string;
          id: string;
          invite_email: string;
          professional_id: string | null;
          revoked_at: string | null;
          status: string;
        };
        Insert: {
          accepted_at?: string | null;
          created_at?: string;
          enterprise_id: string;
          id?: string;
          invite_email: string;
          professional_id?: string | null;
          revoked_at?: string | null;
          status?: string;
        };
        Update: {
          accepted_at?: string | null;
          created_at?: string;
          enterprise_id?: string;
          id?: string;
          invite_email?: string;
          professional_id?: string | null;
          revoked_at?: string | null;
          status?: string;
        };
        Relationships: [];
      };
      community_announcements: {
        Row: {
          body: string;
          created_at: string;
          created_by: string | null;
          id: string;
          tag: string;
          title: string;
        };
        Insert: {
          body?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          tag: string;
          title: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          tag?: string;
          title?: string;
        };
        Relationships: [];
      };
      community_likes: {
        Row: {
          post_id: string;
          user_id: string;
        };
        Insert: {
          post_id: string;
          user_id: string;
        };
        Update: {
          post_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "community_likes_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "community_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      community_posts: {
        Row: {
          author_id: string;
          author_type: string;
          body: string;
          created_at: string;
          id: string;
          kind: string;
          poll_options: string[] | null;
        };
        Insert: {
          author_id: string;
          author_type?: string;
          body: string;
          created_at?: string;
          id?: string;
          kind: string;
          poll_options?: string[] | null;
        };
        Update: {
          author_id?: string;
          author_type?: string;
          body?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          poll_options?: string[] | null;
        };
        Relationships: [];
      };
      community_replies: {
        Row: {
          author_id: string;
          body: string;
          created_at: string;
          id: string;
          post_id: string;
        };
        Insert: {
          author_id: string;
          body: string;
          created_at?: string;
          id?: string;
          post_id: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          created_at?: string;
          id?: string;
          post_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "community_replies_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "community_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      community_reports: {
        Row: {
          created_at: string;
          post_id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          post_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          post_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "community_reports_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "community_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      community_votes: {
        Row: {
          option_index: number;
          post_id: string;
          user_id: string;
        };
        Insert: {
          option_index: number;
          post_id: string;
          user_id: string;
        };
        Update: {
          option_index?: number;
          post_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "community_votes_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "community_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      companies: {
        Row: {
          activity: string | null;
          address: string | null;
          ai: string | null;
          capital_dzd: number | null;
          contact_email: string | null;
          contact_phone: string | null;
          created_at: string;
          description: string | null;
          employees_count: number | null;
          founded_year: number | null;
          id: string;
          legal_form: string | null;
          legal_name: string;
          logo_url: string | null;
          nif: string | null;
          nis: string | null;
          rc: string | null;
          sector: string | null;
          stage: string | null;
          tax_regime: string | null;
          trade_name: string | null;
          updated_at: string;
          user_id: string;
          website: string | null;
          wilaya_code: number | null;
        };
        Insert: {
          activity?: string | null;
          address?: string | null;
          ai?: string | null;
          capital_dzd?: number | null;
          contact_email?: string | null;
          contact_phone?: string | null;
          created_at?: string;
          description?: string | null;
          employees_count?: number | null;
          founded_year?: number | null;
          id?: string;
          legal_form?: string | null;
          legal_name: string;
          logo_url?: string | null;
          nif?: string | null;
          nis?: string | null;
          rc?: string | null;
          sector?: string | null;
          stage?: string | null;
          tax_regime?: string | null;
          trade_name?: string | null;
          updated_at?: string;
          user_id: string;
          website?: string | null;
          wilaya_code?: number | null;
        };
        Update: {
          activity?: string | null;
          address?: string | null;
          ai?: string | null;
          capital_dzd?: number | null;
          contact_email?: string | null;
          contact_phone?: string | null;
          created_at?: string;
          description?: string | null;
          employees_count?: number | null;
          founded_year?: number | null;
          id?: string;
          legal_form?: string | null;
          legal_name?: string;
          logo_url?: string | null;
          nif?: string | null;
          nis?: string | null;
          rc?: string | null;
          sector?: string | null;
          stage?: string | null;
          tax_regime?: string | null;
          trade_name?: string | null;
          updated_at?: string;
          user_id?: string;
          website?: string | null;
          wilaya_code?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "companies_wilaya_code_fkey";
            columns: ["wilaya_code"];
            isOneToOne: false;
            referencedRelation: "wilayas";
            referencedColumns: ["code"];
          },
        ];
      };
      company_assets: {
        Row: {
          account: string;
          cost_dzd: number;
          created_at: string;
          id: string;
          in_service: string;
          invoice_id: string | null;
          name: string;
          out_on: string | null;
          user_id: string;
          years: number | null;
        };
        Insert: {
          account: string;
          cost_dzd: number;
          created_at?: string;
          id?: string;
          in_service: string;
          invoice_id?: string | null;
          name: string;
          out_on?: string | null;
          user_id: string;
          years?: number | null;
        };
        Update: {
          account?: string;
          cost_dzd?: number;
          created_at?: string;
          id?: string;
          in_service?: string;
          invoice_id?: string | null;
          name?: string;
          out_on?: string | null;
          user_id?: string;
          years?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "company_assets_invoice_id_fkey";
            columns: ["invoice_id"];
            isOneToOne: false;
            referencedRelation: "tax_invoices";
            referencedColumns: ["id"];
          },
        ];
      };
      company_listings: {
        Row: {
          company_name: string;
          contact_email: string | null;
          created_at: string;
          description: string | null;
          employees_count: number | null;
          founded_year: number | null;
          id: string;
          is_published: boolean;
          logo_url: string | null;
          revenue_dzd: number | null;
          sector: string | null;
          stage: string | null;
          status: string;
          tags: string[] | null;
          ticket_size_dzd: number | null;
          updated_at: string;
          user_id: string;
          valuation_dzd: number | null;
          website: string | null;
          wilaya_code: number | null;
        };
        Insert: {
          company_name: string;
          contact_email?: string | null;
          created_at?: string;
          description?: string | null;
          employees_count?: number | null;
          founded_year?: number | null;
          id?: string;
          is_published?: boolean;
          logo_url?: string | null;
          revenue_dzd?: number | null;
          sector?: string | null;
          stage?: string | null;
          status?: string;
          tags?: string[] | null;
          ticket_size_dzd?: number | null;
          updated_at?: string;
          user_id: string;
          valuation_dzd?: number | null;
          website?: string | null;
          wilaya_code?: number | null;
        };
        Update: {
          company_name?: string;
          contact_email?: string | null;
          created_at?: string;
          description?: string | null;
          employees_count?: number | null;
          founded_year?: number | null;
          id?: string;
          is_published?: boolean;
          logo_url?: string | null;
          revenue_dzd?: number | null;
          sector?: string | null;
          stage?: string | null;
          status?: string;
          tags?: string[] | null;
          ticket_size_dzd?: number | null;
          updated_at?: string;
          user_id?: string;
          valuation_dzd?: number | null;
          website?: string | null;
          wilaya_code?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "company_listings_wilaya_code_fkey";
            columns: ["wilaya_code"];
            isOneToOne: false;
            referencedRelation: "wilayas";
            referencedColumns: ["code"];
          },
        ];
      };
      contact_messages: {
        Row: {
          created_at: string;
          email: string;
          handled_at: string | null;
          id: string;
          locale: string;
          message: string;
          name: string;
        };
        Insert: {
          created_at?: string;
          email: string;
          handled_at?: string | null;
          id?: string;
          locale?: string;
          message: string;
          name: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          handled_at?: string | null;
          id?: string;
          locale?: string;
          message?: string;
          name?: string;
        };
        Relationships: [];
      };
      dd_items: {
        Row: {
          created_at: string;
          document_id: string | null;
          id: string;
          investor_id: string;
          item_key: string;
          note: string | null;
          opportunity_id: string;
          requested_at: string | null;
          requested_from: string | null;
          status: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          document_id?: string | null;
          id?: string;
          investor_id: string;
          item_key: string;
          note?: string | null;
          opportunity_id: string;
          requested_at?: string | null;
          requested_from?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          document_id?: string | null;
          id?: string;
          investor_id?: string;
          item_key?: string;
          note?: string | null;
          opportunity_id?: string;
          requested_at?: string | null;
          requested_from?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "dd_items_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "dd_items_opportunity_id_fkey";
            columns: ["opportunity_id"];
            isOneToOne: false;
            referencedRelation: "investment_opportunities";
            referencedColumns: ["id"];
          },
        ];
      };
      deadline_marks: {
        Row: {
          created_at: string;
          done_by: string | null;
          done_on: string;
          key: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          done_by?: string | null;
          done_on: string;
          key: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          done_by?: string | null;
          done_on?: string;
          key?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      direct_messages: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          read_at: string | null;
          recipient_id: string;
          sender_id: string;
        };
        Insert: {
          body: string;
          created_at?: string;
          id?: string;
          read_at?: string | null;
          recipient_id: string;
          sender_id: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          read_at?: string | null;
          recipient_id?: string;
          sender_id?: string;
        };
        Relationships: [];
      };
      document_shares: {
        Row: {
          created_at: string;
          document_id: string;
          id: string;
          owner_id: string;
          shared_with: string;
        };
        Insert: {
          created_at?: string;
          document_id: string;
          id?: string;
          owner_id: string;
          shared_with: string;
        };
        Update: {
          created_at?: string;
          document_id?: string;
          id?: string;
          owner_id?: string;
          shared_with?: string;
        };
        Relationships: [
          {
            foreignKeyName: "document_shares_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "documents";
            referencedColumns: ["id"];
          },
        ];
      };
      documents: {
        Row: {
          category: string;
          created_at: string;
          expires_on: string | null;
          file_name: string;
          file_path: string;
          id: string;
          mime_type: string | null;
          notes: string | null;
          owner_id: string;
          size_bytes: number | null;
          title: string;
          updated_at: string;
        };
        Insert: {
          category?: string;
          created_at?: string;
          expires_on?: string | null;
          file_name: string;
          file_path: string;
          id?: string;
          mime_type?: string | null;
          notes?: string | null;
          owner_id: string;
          size_bytes?: number | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          category?: string;
          created_at?: string;
          expires_on?: string | null;
          file_name?: string;
          file_path?: string;
          id?: string;
          mime_type?: string | null;
          notes?: string | null;
          owner_id?: string;
          size_bytes?: number | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      email_send_log: {
        Row: {
          created_at: string;
          error_message: string | null;
          id: string;
          message_id: string | null;
          metadata: Json | null;
          recipient_email: string;
          status: string;
          template_name: string;
        };
        Insert: {
          created_at?: string;
          error_message?: string | null;
          id?: string;
          message_id?: string | null;
          metadata?: Json | null;
          recipient_email: string;
          status: string;
          template_name: string;
        };
        Update: {
          created_at?: string;
          error_message?: string | null;
          id?: string;
          message_id?: string | null;
          metadata?: Json | null;
          recipient_email?: string;
          status?: string;
          template_name?: string;
        };
        Relationships: [];
      };
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number;
          batch_size: number;
          id: number;
          retry_after_until: string | null;
          send_delay_ms: number;
          transactional_email_ttl_minutes: number;
          updated_at: string;
        };
        Insert: {
          auth_email_ttl_minutes?: number;
          batch_size?: number;
          id?: number;
          retry_after_until?: string | null;
          send_delay_ms?: number;
          transactional_email_ttl_minutes?: number;
          updated_at?: string;
        };
        Update: {
          auth_email_ttl_minutes?: number;
          batch_size?: number;
          id?: number;
          retry_after_until?: string | null;
          send_delay_ms?: number;
          transactional_email_ttl_minutes?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      email_unsubscribe_tokens: {
        Row: {
          created_at: string;
          email: string;
          id: string;
          token: string;
          used_at: string | null;
        };
        Insert: {
          created_at?: string;
          email: string;
          id?: string;
          token: string;
          used_at?: string | null;
        };
        Update: {
          created_at?: string;
          email?: string;
          id?: string;
          token?: string;
          used_at?: string | null;
        };
        Relationships: [];
      };
      financial_periods: {
        Row: {
          assets_dzd: number | null;
          cash_dzd: number | null;
          cogs_dzd: number | null;
          created_at: string;
          customers_count: number | null;
          ebitda_dzd: number | null;
          equity_dzd: number | null;
          id: string;
          liabilities_dzd: number | null;
          net_income_dzd: number | null;
          notes: string | null;
          opex_dzd: number | null;
          period_end: string;
          period_label: string;
          period_start: string;
          revenue_dzd: number | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          assets_dzd?: number | null;
          cash_dzd?: number | null;
          cogs_dzd?: number | null;
          created_at?: string;
          customers_count?: number | null;
          ebitda_dzd?: number | null;
          equity_dzd?: number | null;
          id?: string;
          liabilities_dzd?: number | null;
          net_income_dzd?: number | null;
          notes?: string | null;
          opex_dzd?: number | null;
          period_end: string;
          period_label: string;
          period_start: string;
          revenue_dzd?: number | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          assets_dzd?: number | null;
          cash_dzd?: number | null;
          cogs_dzd?: number | null;
          created_at?: string;
          customers_count?: number | null;
          ebitda_dzd?: number | null;
          equity_dzd?: number | null;
          id?: string;
          liabilities_dzd?: number | null;
          net_income_dzd?: number | null;
          notes?: string | null;
          opex_dzd?: number | null;
          period_end?: string;
          period_label?: string;
          period_start?: string;
          revenue_dzd?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      financial_plans: {
        Row: {
          payload: Json;
          report: Json;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          payload?: Json;
          report?: Json;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          payload?: Json;
          report?: Json;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      g50_declarations: {
        Row: {
          approval_note: string | null;
          approval_status: string;
          approved_at: string | null;
          approved_by: string | null;
          computed_data: Json;
          created_at: string;
          deadline_date: string | null;
          id: string;
          input_data: Json;
          notes: string | null;
          period_month: number;
          period_year: number;
          prepared_by: string | null;
          status: string;
          total_due: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          approval_note?: string | null;
          approval_status?: string;
          approved_at?: string | null;
          approved_by?: string | null;
          computed_data?: Json;
          created_at?: string;
          deadline_date?: string | null;
          id?: string;
          input_data?: Json;
          notes?: string | null;
          period_month: number;
          period_year: number;
          prepared_by?: string | null;
          status?: string;
          total_due?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          approval_note?: string | null;
          approval_status?: string;
          approved_at?: string | null;
          approved_by?: string | null;
          computed_data?: Json;
          created_at?: string;
          deadline_date?: string | null;
          id?: string;
          input_data?: Json;
          notes?: string | null;
          period_month?: number;
          period_year?: number;
          prepared_by?: string | null;
          status?: string;
          total_due?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      ifu_years: {
        Row: {
          goods_expected: number;
          goods_made: number | null;
          services_expected: number;
          services_made: number | null;
          updated_at: string;
          user_id: string;
          year: number;
        };
        Insert: {
          goods_expected?: number;
          goods_made?: number | null;
          services_expected?: number;
          services_made?: number | null;
          updated_at?: string;
          user_id: string;
          year: number;
        };
        Update: {
          goods_expected?: number;
          goods_made?: number | null;
          services_expected?: number;
          services_made?: number | null;
          updated_at?: string;
          user_id?: string;
          year?: number;
        };
        Relationships: [];
      };
      investment_opportunities: {
        Row: {
          company_name: string;
          created_at: string;
          description: string | null;
          ebitda_dzd: number | null;
          id: string;
          listing_id: string | null;
          listing_owner_id: string | null;
          notes: string | null;
          recommendation: Database["public"]["Enums"]["opportunity_recommendation"];
          revenue_dzd: number | null;
          score_financial: number | null;
          score_legal: number | null;
          score_market: number | null;
          score_overall: number | null;
          score_risk: number | null;
          score_team: number | null;
          sector: string | null;
          stage: string | null;
          status: Database["public"]["Enums"]["opportunity_status"];
          ticket_size_dzd: number | null;
          updated_at: string;
          user_id: string;
          valuation_dzd: number | null;
          wilaya_code: number | null;
        };
        Insert: {
          company_name: string;
          created_at?: string;
          description?: string | null;
          ebitda_dzd?: number | null;
          id?: string;
          listing_id?: string | null;
          listing_owner_id?: string | null;
          notes?: string | null;
          recommendation?: Database["public"]["Enums"]["opportunity_recommendation"];
          revenue_dzd?: number | null;
          score_financial?: number | null;
          score_legal?: number | null;
          score_market?: number | null;
          score_overall?: number | null;
          score_risk?: number | null;
          score_team?: number | null;
          sector?: string | null;
          stage?: string | null;
          status?: Database["public"]["Enums"]["opportunity_status"];
          ticket_size_dzd?: number | null;
          updated_at?: string;
          user_id: string;
          valuation_dzd?: number | null;
          wilaya_code?: number | null;
        };
        Update: {
          company_name?: string;
          created_at?: string;
          description?: string | null;
          ebitda_dzd?: number | null;
          id?: string;
          listing_id?: string | null;
          listing_owner_id?: string | null;
          notes?: string | null;
          recommendation?: Database["public"]["Enums"]["opportunity_recommendation"];
          revenue_dzd?: number | null;
          score_financial?: number | null;
          score_legal?: number | null;
          score_market?: number | null;
          score_overall?: number | null;
          score_risk?: number | null;
          score_team?: number | null;
          sector?: string | null;
          stage?: string | null;
          status?: Database["public"]["Enums"]["opportunity_status"];
          ticket_size_dzd?: number | null;
          updated_at?: string;
          user_id?: string;
          valuation_dzd?: number | null;
          wilaya_code?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "investment_opportunities_listing_id_fkey";
            columns: ["listing_id"];
            isOneToOne: false;
            referencedRelation: "company_listings";
            referencedColumns: ["id"];
          },
        ];
      };
      investment_rounds: {
        Row: {
          close_date: string | null;
          created_at: string;
          id: string;
          notes: string | null;
          open_date: string | null;
          pre_money_dzd: number | null;
          raised_amount_dzd: number | null;
          round_name: string;
          status: string;
          target_amount_dzd: number | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          close_date?: string | null;
          created_at?: string;
          id?: string;
          notes?: string | null;
          open_date?: string | null;
          pre_money_dzd?: number | null;
          raised_amount_dzd?: number | null;
          round_name: string;
          status?: string;
          target_amount_dzd?: number | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          close_date?: string | null;
          created_at?: string;
          id?: string;
          notes?: string | null;
          open_date?: string | null;
          pre_money_dzd?: number | null;
          raised_amount_dzd?: number | null;
          round_name?: string;
          status?: string;
          target_amount_dzd?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      invoice_payments: {
        Row: {
          amount_dzd: number;
          created_at: string;
          created_by: string | null;
          id: string;
          invoice_id: string;
          method: string;
          note: string | null;
          paid_on: string;
          user_id: string;
        };
        Insert: {
          amount_dzd: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          invoice_id: string;
          method: string;
          note?: string | null;
          paid_on: string;
          user_id: string;
        };
        Update: {
          amount_dzd?: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          invoice_id?: string;
          method?: string;
          note?: string | null;
          paid_on?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "invoice_payments_invoice_id_fkey";
            columns: ["invoice_id"];
            isOneToOne: false;
            referencedRelation: "tax_invoices";
            referencedColumns: ["id"];
          },
        ];
      };
      lms_certificates: {
        Row: {
          course_id: string;
          id: string;
          issued_at: string;
          user_id: string;
          verification_code: string;
        };
        Insert: {
          course_id: string;
          id?: string;
          issued_at?: string;
          user_id: string;
          verification_code?: string;
        };
        Update: {
          course_id?: string;
          id?: string;
          issued_at?: string;
          user_id?: string;
          verification_code?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lms_certificates_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "lms_courses";
            referencedColumns: ["id"];
          },
        ];
      };
      lms_courses: {
        Row: {
          category: string | null;
          cover_url: string | null;
          created_at: string;
          description: string | null;
          duration_minutes: number | null;
          id: string;
          instructor_id: string | null;
          is_published: boolean;
          language: string;
          level: string;
          price_dzd: number;
          slug: string;
          subtitle: string | null;
          title: string;
          updated_at: string;
        };
        Insert: {
          category?: string | null;
          cover_url?: string | null;
          created_at?: string;
          description?: string | null;
          duration_minutes?: number | null;
          id?: string;
          instructor_id?: string | null;
          is_published?: boolean;
          language?: string;
          level?: string;
          price_dzd?: number;
          slug: string;
          subtitle?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          category?: string | null;
          cover_url?: string | null;
          created_at?: string;
          description?: string | null;
          duration_minutes?: number | null;
          id?: string;
          instructor_id?: string | null;
          is_published?: boolean;
          language?: string;
          level?: string;
          price_dzd?: number;
          slug?: string;
          subtitle?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      lms_enrollments: {
        Row: {
          completed_at: string | null;
          course_id: string;
          enrolled_at: string;
          exam_requested_at: string | null;
          id: string;
          progress_pct: number;
          status: string;
          user_id: string;
        };
        Insert: {
          completed_at?: string | null;
          course_id: string;
          enrolled_at?: string;
          exam_requested_at?: string | null;
          id?: string;
          progress_pct?: number;
          status?: string;
          user_id: string;
        };
        Update: {
          completed_at?: string | null;
          course_id?: string;
          enrolled_at?: string;
          exam_requested_at?: string | null;
          id?: string;
          progress_pct?: number;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lms_enrollments_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "lms_courses";
            referencedColumns: ["id"];
          },
        ];
      };
      lms_lesson_progress: {
        Row: {
          completed_at: string | null;
          id: string;
          is_completed: boolean;
          lesson_id: string;
          user_id: string;
        };
        Insert: {
          completed_at?: string | null;
          id?: string;
          is_completed?: boolean;
          lesson_id: string;
          user_id: string;
        };
        Update: {
          completed_at?: string | null;
          id?: string;
          is_completed?: boolean;
          lesson_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lms_lesson_progress_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lms_lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      lms_lessons: {
        Row: {
          content_md: string | null;
          created_at: string;
          duration_minutes: number | null;
          id: string;
          is_free_preview: boolean;
          module_id: string;
          pdf_url: string | null;
          position: number;
          title: string;
          video_url: string | null;
        };
        Insert: {
          content_md?: string | null;
          created_at?: string;
          duration_minutes?: number | null;
          id?: string;
          is_free_preview?: boolean;
          module_id: string;
          pdf_url?: string | null;
          position?: number;
          title: string;
          video_url?: string | null;
        };
        Update: {
          content_md?: string | null;
          created_at?: string;
          duration_minutes?: number | null;
          id?: string;
          is_free_preview?: boolean;
          module_id?: string;
          pdf_url?: string | null;
          position?: number;
          title?: string;
          video_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "lms_lessons_module_id_fkey";
            columns: ["module_id"];
            isOneToOne: false;
            referencedRelation: "lms_modules";
            referencedColumns: ["id"];
          },
        ];
      };
      lms_modules: {
        Row: {
          course_id: string;
          created_at: string;
          id: string;
          position: number;
          title: string;
        };
        Insert: {
          course_id: string;
          created_at?: string;
          id?: string;
          position?: number;
          title: string;
        };
        Update: {
          course_id?: string;
          created_at?: string;
          id?: string;
          position?: number;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lms_modules_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "lms_courses";
            referencedColumns: ["id"];
          },
        ];
      };
      lms_quiz_assignments: {
        Row: {
          assigned_at: string;
          assigned_by: string;
          course_id: string;
          expires_at: string | null;
          id: string;
          quiz_id: string;
          started_at: string | null;
          status: string;
          student_id: string;
        };
        Insert: {
          assigned_at?: string;
          assigned_by: string;
          course_id: string;
          expires_at?: string | null;
          id?: string;
          quiz_id: string;
          started_at?: string | null;
          status?: string;
          student_id: string;
        };
        Update: {
          assigned_at?: string;
          assigned_by?: string;
          course_id?: string;
          expires_at?: string | null;
          id?: string;
          quiz_id?: string;
          started_at?: string | null;
          status?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lms_quiz_assignments_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "lms_courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lms_quiz_assignments_quiz_id_fkey";
            columns: ["quiz_id"];
            isOneToOne: false;
            referencedRelation: "lms_quizzes";
            referencedColumns: ["id"];
          },
        ];
      };
      lms_quiz_attempts: {
        Row: {
          answers: Json | null;
          attempted_at: string;
          id: string;
          max_score: number;
          passed: boolean;
          quiz_id: string;
          score: number;
          user_id: string;
        };
        Insert: {
          answers?: Json | null;
          attempted_at?: string;
          id?: string;
          max_score?: number;
          passed?: boolean;
          quiz_id: string;
          score?: number;
          user_id: string;
        };
        Update: {
          answers?: Json | null;
          attempted_at?: string;
          id?: string;
          max_score?: number;
          passed?: boolean;
          quiz_id?: string;
          score?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lms_quiz_attempts_quiz_id_fkey";
            columns: ["quiz_id"];
            isOneToOne: false;
            referencedRelation: "lms_quizzes";
            referencedColumns: ["id"];
          },
        ];
      };
      lms_quiz_choices: {
        Row: {
          choice_text: string;
          id: string;
          is_correct: boolean;
          position: number;
          question_id: string;
        };
        Insert: {
          choice_text: string;
          id?: string;
          is_correct?: boolean;
          position?: number;
          question_id: string;
        };
        Update: {
          choice_text?: string;
          id?: string;
          is_correct?: boolean;
          position?: number;
          question_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lms_quiz_choices_question_id_fkey";
            columns: ["question_id"];
            isOneToOne: false;
            referencedRelation: "lms_quiz_questions";
            referencedColumns: ["id"];
          },
        ];
      };
      lms_quiz_questions: {
        Row: {
          created_at: string;
          id: string;
          points: number;
          position: number;
          question_text: string;
          question_type: string;
          quiz_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          points?: number;
          position?: number;
          question_text: string;
          question_type?: string;
          quiz_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          points?: number;
          position?: number;
          question_text?: string;
          question_type?: string;
          quiz_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lms_quiz_questions_quiz_id_fkey";
            columns: ["quiz_id"];
            isOneToOne: false;
            referencedRelation: "lms_quizzes";
            referencedColumns: ["id"];
          },
        ];
      };
      lms_quizzes: {
        Row: {
          course_id: string | null;
          created_at: string;
          created_by: string | null;
          description: string | null;
          id: string;
          lesson_id: string | null;
          pass_score: number;
          source: string;
          time_limit_minutes: number | null;
          title: string;
        };
        Insert: {
          course_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          lesson_id?: string | null;
          pass_score?: number;
          source?: string;
          time_limit_minutes?: number | null;
          title: string;
        };
        Update: {
          course_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          lesson_id?: string | null;
          pass_score?: number;
          source?: string;
          time_limit_minutes?: number | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "lms_quizzes_course_id_fkey";
            columns: ["course_id"];
            isOneToOne: false;
            referencedRelation: "lms_courses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lms_quizzes_lesson_id_fkey";
            columns: ["lesson_id"];
            isOneToOne: false;
            referencedRelation: "lms_lessons";
            referencedColumns: ["id"];
          },
        ];
      };
      memo_comments: {
        Row: {
          author_id: string;
          body: string;
          chapter: string;
          created_at: string;
          id: string;
          owner_id: string;
          resolved_at: string | null;
        };
        Insert: {
          author_id: string;
          body: string;
          chapter: string;
          created_at?: string;
          id?: string;
          owner_id: string;
          resolved_at?: string | null;
        };
        Update: {
          author_id?: string;
          body?: string;
          chapter?: string;
          created_at?: string;
          id?: string;
          owner_id?: string;
          resolved_at?: string | null;
        };
        Relationships: [];
      };
      memo_supervisors: {
        Row: {
          created_at: string;
          decided_at: string | null;
          id: string;
          invite_email: string;
          owner_id: string;
          status: string;
          supervisor_id: string | null;
        };
        Insert: {
          created_at?: string;
          decided_at?: string | null;
          id?: string;
          invite_email: string;
          owner_id: string;
          status?: string;
          supervisor_id?: string | null;
        };
        Update: {
          created_at?: string;
          decided_at?: string | null;
          id?: string;
          invite_email?: string;
          owner_id?: string;
          status?: string;
          supervisor_id?: string | null;
        };
        Relationships: [];
      };
      message_feedback: {
        Row: {
          comment: string | null;
          created_at: string;
          id: string;
          message_id: string;
          rating: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          comment?: string | null;
          created_at?: string;
          id?: string;
          message_id: string;
          rating: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          comment?: string | null;
          created_at?: string;
          id?: string;
          message_id?: string;
          rating?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "message_feedback_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "chat_messages";
            referencedColumns: ["id"];
          },
        ];
      };
      month_closings: {
        Row: {
          closed_at: string;
          closed_by: string | null;
          id: string;
          period_month: number;
          period_year: number;
          seal: string | null;
          stock_goods: number;
          stock_materials: number;
          totals: Json;
          user_id: string;
        };
        Insert: {
          closed_at?: string;
          closed_by?: string | null;
          id?: string;
          period_month: number;
          period_year: number;
          seal?: string | null;
          stock_goods?: number;
          stock_materials?: number;
          totals?: Json;
          user_id: string;
        };
        Update: {
          closed_at?: string;
          closed_by?: string | null;
          id?: string;
          period_month?: number;
          period_year?: number;
          seal?: string | null;
          stock_goods?: number;
          stock_materials?: number;
          totals?: Json;
          user_id?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          body: string | null;
          created_at: string;
          id: string;
          link: string | null;
          read_at: string | null;
          title: string;
          type: string;
          user_id: string;
        };
        Insert: {
          body?: string | null;
          created_at?: string;
          id?: string;
          link?: string | null;
          read_at?: string | null;
          title: string;
          type?: string;
          user_id: string;
        };
        Update: {
          body?: string | null;
          created_at?: string;
          id?: string;
          link?: string | null;
          read_at?: string | null;
          title?: string;
          type?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      opportunity_shares: {
        Row: {
          created_at: string;
          id: string;
          opportunity_id: string;
          owner_id: string;
          permission: string;
          shared_with: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          opportunity_id: string;
          owner_id: string;
          permission?: string;
          shared_with: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          opportunity_id?: string;
          owner_id?: string;
          permission?: string;
          shared_with?: string;
        };
        Relationships: [
          {
            foreignKeyName: "opportunity_shares_opportunity_id_fkey";
            columns: ["opportunity_id"];
            isOneToOne: false;
            referencedRelation: "investment_opportunities";
            referencedColumns: ["id"];
          },
        ];
      };
      payroll_slips: {
        Row: {
          cnas_employee: number;
          cnas_employer: number;
          created_at: string;
          days_worked: number | null;
          employee_name: string;
          employer_address: string | null;
          employer_name: string | null;
          employer_nif: string | null;
          gross_salary: number;
          hire_date: string | null;
          id: string;
          irg: number;
          job_title: string | null;
          matricule: string | null;
          net_salary: number;
          notes: string | null;
          period_month: number;
          period_year: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          cnas_employee?: number;
          cnas_employer?: number;
          created_at?: string;
          days_worked?: number | null;
          employee_name: string;
          employer_address?: string | null;
          employer_name?: string | null;
          employer_nif?: string | null;
          gross_salary?: number;
          hire_date?: string | null;
          id?: string;
          irg?: number;
          job_title?: string | null;
          matricule?: string | null;
          net_salary?: number;
          notes?: string | null;
          period_month: number;
          period_year: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          cnas_employee?: number;
          cnas_employer?: number;
          created_at?: string;
          days_worked?: number | null;
          employee_name?: string;
          employer_address?: string | null;
          employer_name?: string | null;
          employer_nif?: string | null;
          gross_salary?: number;
          hire_date?: string | null;
          id?: string;
          irg?: number;
          job_title?: string | null;
          matricule?: string | null;
          net_salary?: number;
          notes?: string | null;
          period_month?: number;
          period_year?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      platform_settings: {
        Row: {
          key: string;
          updated_at: string;
          value: Json;
        };
        Insert: {
          key: string;
          updated_at?: string;
          value: Json;
        };
        Update: {
          key?: string;
          updated_at?: string;
          value?: Json;
        };
        Relationships: [];
      };
      portfolio_investments: {
        Row: {
          amount_dzd: number;
          company_name: string;
          created_at: string;
          current_valuation_dzd: number | null;
          entry_valuation_dzd: number | null;
          equity_pct: number | null;
          exit_amount_dzd: number | null;
          id: string;
          invested_on: string;
          investor_id: string;
          notes: string | null;
          opportunity_id: string | null;
          sector: string | null;
          status: string;
          updated_at: string;
        };
        Insert: {
          amount_dzd: number;
          company_name: string;
          created_at?: string;
          current_valuation_dzd?: number | null;
          entry_valuation_dzd?: number | null;
          equity_pct?: number | null;
          exit_amount_dzd?: number | null;
          id?: string;
          invested_on: string;
          investor_id: string;
          notes?: string | null;
          opportunity_id?: string | null;
          sector?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          amount_dzd?: number;
          company_name?: string;
          created_at?: string;
          current_valuation_dzd?: number | null;
          entry_valuation_dzd?: number | null;
          equity_pct?: number | null;
          exit_amount_dzd?: number | null;
          id?: string;
          invested_on?: string;
          investor_id?: string;
          notes?: string | null;
          opportunity_id?: string | null;
          sector?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "portfolio_investments_opportunity_id_fkey";
            columns: ["opportunity_id"];
            isOneToOne: false;
            referencedRelation: "investment_opportunities";
            referencedColumns: ["id"];
          },
        ];
      };
      portfolio_updates: {
        Row: {
          cash_dzd: number | null;
          created_at: string;
          ebitda_dzd: number | null;
          employees: number | null;
          health: string;
          id: string;
          investment_id: string;
          investor_id: string;
          note: string | null;
          period_end: string;
          revenue_dzd: number | null;
        };
        Insert: {
          cash_dzd?: number | null;
          created_at?: string;
          ebitda_dzd?: number | null;
          employees?: number | null;
          health?: string;
          id?: string;
          investment_id: string;
          investor_id: string;
          note?: string | null;
          period_end: string;
          revenue_dzd?: number | null;
        };
        Update: {
          cash_dzd?: number | null;
          created_at?: string;
          ebitda_dzd?: number | null;
          employees?: number | null;
          health?: string;
          id?: string;
          investment_id?: string;
          investor_id?: string;
          note?: string | null;
          period_end?: string;
          revenue_dzd?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "portfolio_updates_investment_id_fkey";
            columns: ["investment_id"];
            isOneToOne: false;
            referencedRelation: "portfolio_investments";
            referencedColumns: ["id"];
          },
        ];
      };
      practice_scores: {
        Row: {
          attempts: number;
          best_streak: number;
          correct: number;
          streak: number;
          topic: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          attempts?: number;
          best_streak?: number;
          correct?: number;
          streak?: number;
          topic: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          attempts?: number;
          best_streak?: number;
          correct?: number;
          streak?: number;
          topic?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      pro_analyses: {
        Row: {
          analysis_type: string | null;
          client_id: string | null;
          created_at: string;
          data: Json;
          id: string;
          score: number | null;
          summary: string | null;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          analysis_type?: string | null;
          client_id?: string | null;
          created_at?: string;
          data?: Json;
          id?: string;
          score?: number | null;
          summary?: string | null;
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          analysis_type?: string | null;
          client_id?: string | null;
          created_at?: string;
          data?: Json;
          id?: string;
          score?: number | null;
          summary?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pro_analyses_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "pro_clients";
            referencedColumns: ["id"];
          },
        ];
      };
      pro_appointments: {
        Row: {
          client_id: string | null;
          created_at: string;
          duration_minutes: number;
          id: string;
          location: string | null;
          notes: string | null;
          scheduled_at: string;
          status: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          client_id?: string | null;
          created_at?: string;
          duration_minutes?: number;
          id?: string;
          location?: string | null;
          notes?: string | null;
          scheduled_at: string;
          status?: string;
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          client_id?: string | null;
          created_at?: string;
          duration_minutes?: number;
          id?: string;
          location?: string | null;
          notes?: string | null;
          scheduled_at?: string;
          status?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pro_appointments_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "pro_clients";
            referencedColumns: ["id"];
          },
        ];
      };
      pro_clients: {
        Row: {
          company: string | null;
          created_at: string;
          email: string | null;
          full_name: string;
          id: string;
          notes: string | null;
          phone: string | null;
          sector: string | null;
          status: string;
          updated_at: string;
          user_id: string;
          wilaya_code: number | null;
        };
        Insert: {
          company?: string | null;
          created_at?: string;
          email?: string | null;
          full_name: string;
          id?: string;
          notes?: string | null;
          phone?: string | null;
          sector?: string | null;
          status?: string;
          updated_at?: string;
          user_id: string;
          wilaya_code?: number | null;
        };
        Update: {
          company?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id?: string;
          notes?: string | null;
          phone?: string | null;
          sector?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
          wilaya_code?: number | null;
        };
        Relationships: [];
      };
      pro_compliance_checks: {
        Row: {
          client_id: string | null;
          created_at: string;
          framework: string;
          id: string;
          item: string;
          notes: string | null;
          reviewed_at: string | null;
          severity: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          client_id?: string | null;
          created_at?: string;
          framework: string;
          id?: string;
          item: string;
          notes?: string | null;
          reviewed_at?: string | null;
          severity?: string;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          client_id?: string | null;
          created_at?: string;
          framework?: string;
          id?: string;
          item?: string;
          notes?: string | null;
          reviewed_at?: string | null;
          severity?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pro_compliance_checks_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "pro_clients";
            referencedColumns: ["id"];
          },
        ];
      };
      pro_engagements: {
        Row: {
          client_id: string | null;
          created_at: string;
          description: string | null;
          end_date: string | null;
          engagement_type: string | null;
          fee_dzd: number | null;
          id: string;
          progress: number;
          start_date: string | null;
          status: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          client_id?: string | null;
          created_at?: string;
          description?: string | null;
          end_date?: string | null;
          engagement_type?: string | null;
          fee_dzd?: number | null;
          id?: string;
          progress?: number;
          start_date?: string | null;
          status?: string;
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          client_id?: string | null;
          created_at?: string;
          description?: string | null;
          end_date?: string | null;
          engagement_type?: string | null;
          fee_dzd?: number | null;
          id?: string;
          progress?: number;
          start_date?: string | null;
          status?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pro_engagements_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "pro_clients";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          account_subtype: string | null;
          account_type: Database["public"]["Enums"]["account_type"];
          avatar_url: string | null;
          created_at: string;
          email: string | null;
          first_name: string | null;
          id: string;
          last_name: string | null;
          last_seen_at: string | null;
          locale: string;
          phone: string | null;
          terms_accepted_at: string | null;
          terms_version: string | null;
          updated_at: string;
          wilaya_code: number | null;
        };
        Insert: {
          account_subtype?: string | null;
          account_type?: Database["public"]["Enums"]["account_type"];
          avatar_url?: string | null;
          created_at?: string;
          email?: string | null;
          first_name?: string | null;
          id: string;
          last_name?: string | null;
          last_seen_at?: string | null;
          locale?: string;
          phone?: string | null;
          terms_accepted_at?: string | null;
          terms_version?: string | null;
          updated_at?: string;
          wilaya_code?: number | null;
        };
        Update: {
          account_subtype?: string | null;
          account_type?: Database["public"]["Enums"]["account_type"];
          avatar_url?: string | null;
          created_at?: string;
          email?: string | null;
          first_name?: string | null;
          id?: string;
          last_name?: string | null;
          last_seen_at?: string | null;
          locale?: string;
          phone?: string | null;
          terms_accepted_at?: string | null;
          terms_version?: string | null;
          updated_at?: string;
          wilaya_code?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_wilaya_code_fkey";
            columns: ["wilaya_code"];
            isOneToOne: false;
            referencedRelation: "wilayas";
            referencedColumns: ["code"];
          },
        ];
      };
      risk_items: {
        Row: {
          category: string | null;
          created_at: string;
          due_date: string | null;
          id: string;
          impact: Database["public"]["Enums"]["risk_level"];
          likelihood: Database["public"]["Enums"]["risk_level"];
          mitigation: string | null;
          owner: string | null;
          status: Database["public"]["Enums"]["risk_status"];
          title: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          category?: string | null;
          created_at?: string;
          due_date?: string | null;
          id?: string;
          impact?: Database["public"]["Enums"]["risk_level"];
          likelihood?: Database["public"]["Enums"]["risk_level"];
          mitigation?: string | null;
          owner?: string | null;
          status?: Database["public"]["Enums"]["risk_status"];
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          category?: string | null;
          created_at?: string;
          due_date?: string | null;
          id?: string;
          impact?: Database["public"]["Enums"]["risk_level"];
          likelihood?: Database["public"]["Enums"]["risk_level"];
          mitigation?: string | null;
          owner?: string | null;
          status?: Database["public"]["Enums"]["risk_status"];
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      room_decisions: {
        Row: {
          assignee_id: string | null;
          body: string;
          created_at: string;
          created_by: string | null;
          done_at: string | null;
          due_date: string | null;
          id: string;
          room_id: string;
        };
        Insert: {
          assignee_id?: string | null;
          body: string;
          created_at?: string;
          created_by?: string | null;
          done_at?: string | null;
          due_date?: string | null;
          id?: string;
          room_id: string;
        };
        Update: {
          assignee_id?: string | null;
          body?: string;
          created_at?: string;
          created_by?: string | null;
          done_at?: string | null;
          due_date?: string | null;
          id?: string;
          room_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "room_decisions_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          },
        ];
      };
      room_members: {
        Row: {
          invited_at: string;
          invited_by: string | null;
          last_seen_at: string | null;
          role: string;
          room_id: string;
          status: string;
          user_id: string;
        };
        Insert: {
          invited_at?: string;
          invited_by?: string | null;
          last_seen_at?: string | null;
          role?: string;
          room_id: string;
          status?: string;
          user_id: string;
        };
        Update: {
          invited_at?: string;
          invited_by?: string | null;
          last_seen_at?: string | null;
          role?: string;
          room_id?: string;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "room_members_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          },
        ];
      };
      room_messages: {
        Row: {
          author_id: string;
          body: string;
          created_at: string;
          id: string;
          kind: string;
          room_id: string;
        };
        Insert: {
          author_id: string;
          body: string;
          created_at?: string;
          id?: string;
          kind?: string;
          room_id: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          room_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "room_messages_room_id_fkey";
            columns: ["room_id"];
            isOneToOne: false;
            referencedRelation: "rooms";
            referencedColumns: ["id"];
          },
        ];
      };
      room_voice: {
        Row: {
          joined_at: string;
          muted: boolean;
          room_id: string;
          seen_at: string;
          session_id: string;
          user_id: string;
        };
        Insert: {
          joined_at?: string;
          muted?: boolean;
          room_id: string;
          seen_at?: string;
          session_id: string;
          user_id: string;
        };
        Update: {
          joined_at?: string;
          muted?: boolean;
          room_id?: string;
          seen_at?: string;
          session_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "room_voice_room_id_user_id_fkey";
            columns: ["room_id", "user_id"];
            isOneToOne: true;
            referencedRelation: "room_members";
            referencedColumns: ["room_id", "user_id"];
          },
        ];
      };
      room_voice_signals: {
        Row: {
          created_at: string;
          from_session: string;
          id: number;
          payload: Json;
          to_session: string;
        };
        Insert: {
          created_at?: string;
          from_session: string;
          id?: never;
          payload: Json;
          to_session: string;
        };
        Update: {
          created_at?: string;
          from_session?: string;
          id?: never;
          payload?: Json;
          to_session?: string;
        };
        Relationships: [
          {
            foreignKeyName: "room_voice_signals_from_session_fkey";
            columns: ["from_session"];
            isOneToOne: false;
            referencedRelation: "room_voice";
            referencedColumns: ["session_id"];
          },
          {
            foreignKeyName: "room_voice_signals_to_session_fkey";
            columns: ["to_session"];
            isOneToOne: false;
            referencedRelation: "room_voice";
            referencedColumns: ["session_id"];
          },
        ];
      };
      rooms: {
        Row: {
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          created_by: string | null;
          file_owner_id: string | null;
          id: string;
          kind: string;
          minutes: Json | null;
          opening_total: number | null;
          period_month: number | null;
          period_year: number | null;
          starts_at: string | null;
          status: string;
          title: string;
        };
        Insert: {
          closed_at?: string | null;
          closed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          file_owner_id?: string | null;
          id?: string;
          kind?: string;
          minutes?: Json | null;
          opening_total?: number | null;
          period_month?: number | null;
          period_year?: number | null;
          starts_at?: string | null;
          status?: string;
          title: string;
        };
        Update: {
          closed_at?: string | null;
          closed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          file_owner_id?: string | null;
          id?: string;
          kind?: string;
          minutes?: Json | null;
          opening_total?: number | null;
          period_month?: number | null;
          period_year?: number | null;
          starts_at?: string | null;
          status?: string;
          title?: string;
        };
        Relationships: [];
      };
      scf_accounts: {
        Row: {
          class_num: number;
          code: string;
          created_at: string;
          id: string;
          is_system: boolean;
          label: string;
          user_id: string;
        };
        Insert: {
          class_num: number;
          code: string;
          created_at?: string;
          id?: string;
          is_system?: boolean;
          label: string;
          user_id: string;
        };
        Update: {
          class_num?: number;
          code?: string;
          created_at?: string;
          id?: string;
          is_system?: boolean;
          label?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      scf_journal_entries: {
        Row: {
          created_at: string;
          description: string;
          entry_date: string;
          id: string;
          reference: string | null;
          source_id: string | null;
          source_key: string | null;
          source_type: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          description: string;
          entry_date?: string;
          id?: string;
          reference?: string | null;
          source_id?: string | null;
          source_key?: string | null;
          source_type?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          entry_date?: string;
          id?: string;
          reference?: string | null;
          source_id?: string | null;
          source_key?: string | null;
          source_type?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      scf_journal_lines: {
        Row: {
          account_code: string;
          credit: number;
          debit: number;
          entry_id: string;
          id: string;
          label: string | null;
          position: number;
        };
        Insert: {
          account_code: string;
          credit?: number;
          debit?: number;
          entry_id: string;
          id?: string;
          label?: string | null;
          position?: number;
        };
        Update: {
          account_code?: string;
          credit?: number;
          debit?: number;
          entry_id?: string;
          id?: string;
          label?: string | null;
          position?: number;
        };
        Relationships: [
          {
            foreignKeyName: "scf_journal_lines_entry_id_fkey";
            columns: ["entry_id"];
            isOneToOne: false;
            referencedRelation: "scf_journal_entries";
            referencedColumns: ["id"];
          },
        ];
      };
      sme_compliance_obligations: {
        Row: {
          category: string;
          created_at: string;
          due_day: number | null;
          frequency: string;
          id: string;
          next_due_date: string | null;
          notes: string | null;
          status: string;
          title: string;
          user_id: string;
        };
        Insert: {
          category?: string;
          created_at?: string;
          due_day?: number | null;
          frequency?: string;
          id?: string;
          next_due_date?: string | null;
          notes?: string | null;
          status?: string;
          title: string;
          user_id: string;
        };
        Update: {
          category?: string;
          created_at?: string;
          due_day?: number | null;
          frequency?: string;
          id?: string;
          next_due_date?: string | null;
          notes?: string | null;
          status?: string;
          title?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      sme_control_assessments: {
        Row: {
          created_at: string;
          id: string;
          report: Json;
          scores: Json;
          total_score: number | null;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          report?: Json;
          scores?: Json;
          total_score?: number | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          report?: Json;
          scores?: Json;
          total_score?: number | null;
          user_id?: string;
        };
        Relationships: [];
      };
      startup_assessments: {
        Row: {
          created_at: string;
          id: string;
          kind: string;
          payload: Json;
          report: Json;
          score: number | null;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          kind: string;
          payload?: Json;
          report?: Json;
          score?: number | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: string;
          payload?: Json;
          report?: Json;
          score?: number | null;
          user_id?: string;
        };
        Relationships: [];
      };
      startup_compliance_alerts: {
        Row: {
          body: string | null;
          category: string;
          created_at: string;
          due_at: string | null;
          id: string;
          severity: string;
          status: string;
          title: string;
          user_id: string;
        };
        Insert: {
          body?: string | null;
          category: string;
          created_at?: string;
          due_at?: string | null;
          id?: string;
          severity?: string;
          status?: string;
          title: string;
          user_id: string;
        };
        Update: {
          body?: string | null;
          category?: string;
          created_at?: string;
          due_at?: string | null;
          id?: string;
          severity?: string;
          status?: string;
          title?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      startup_works: {
        Row: {
          id: string;
          module: string;
          payload: Json;
          project_title: string;
          report: Json;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          id?: string;
          module: string;
          payload?: Json;
          project_title?: string;
          report?: Json;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          id?: string;
          module?: string;
          payload?: Json;
          project_title?: string;
          report?: Json;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      student_journeys: {
        Row: {
          created_at: string;
          defense_on: string | null;
          graduated_at: string | null;
          info: Json;
          path: string | null;
          register_by: string | null;
          steps_done: string[];
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          defense_on?: string | null;
          graduated_at?: string | null;
          info?: Json;
          path?: string | null;
          register_by?: string | null;
          steps_done?: string[];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          defense_on?: string | null;
          graduated_at?: string | null;
          info?: Json;
          path?: string | null;
          register_by?: string | null;
          steps_done?: string[];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      student_works: {
        Row: {
          content: Json;
          module: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          content?: Json;
          module: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          content?: Json;
          module?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      subscription_requests: {
        Row: {
          amount_dzd: number;
          answer: string | null;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          id: string;
          months: number;
          note: string | null;
          plan: string;
          receipt_path: string | null;
          status: string;
          user_id: string;
        };
        Insert: {
          amount_dzd: number;
          answer?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          id?: string;
          months: number;
          note?: string | null;
          plan: string;
          receipt_path?: string | null;
          status?: string;
          user_id: string;
        };
        Update: {
          amount_dzd?: number;
          answer?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          id?: string;
          months?: number;
          note?: string | null;
          plan?: string;
          receipt_path?: string | null;
          status?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      subscriptions: {
        Row: {
          created_at: string;
          current_period_end: string | null;
          discount_code: string | null;
          id: string;
          plan: Database["public"]["Enums"]["subscription_plan"];
          status: Database["public"]["Enums"]["subscription_status"];
          trial_ends_at: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          current_period_end?: string | null;
          discount_code?: string | null;
          id?: string;
          plan?: Database["public"]["Enums"]["subscription_plan"];
          status?: Database["public"]["Enums"]["subscription_status"];
          trial_ends_at?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          current_period_end?: string | null;
          discount_code?: string | null;
          id?: string;
          plan?: Database["public"]["Enums"]["subscription_plan"];
          status?: Database["public"]["Enums"]["subscription_status"];
          trial_ends_at?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      suppressed_emails: {
        Row: {
          created_at: string;
          email: string;
          id: string;
          metadata: Json | null;
          reason: string;
        };
        Insert: {
          created_at?: string;
          email: string;
          id?: string;
          metadata?: Json | null;
          reason: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          id?: string;
          metadata?: Json | null;
          reason?: string;
        };
        Relationships: [];
      };
      tax_invoices: {
        Row: {
          buyer_address: string | null;
          buyer_name: string;
          buyer_nif: string | null;
          buyer_nis: string | null;
          buyer_rc: string | null;
          created_at: string;
          credit_of: string | null;
          due_date: string | null;
          id: string;
          invoice_date: string;
          invoice_number: string;
          invoice_type: string;
          lines: Json;
          nature: string;
          notes: string | null;
          payment_method: string | null;
          seller_address: string | null;
          seller_ai: string | null;
          seller_name: string;
          seller_nif: string | null;
          seller_nis: string | null;
          seller_rc: string | null;
          totals: Json;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          buyer_address?: string | null;
          buyer_name: string;
          buyer_nif?: string | null;
          buyer_nis?: string | null;
          buyer_rc?: string | null;
          created_at?: string;
          credit_of?: string | null;
          due_date?: string | null;
          id?: string;
          invoice_date?: string;
          invoice_number: string;
          invoice_type?: string;
          lines?: Json;
          nature?: string;
          notes?: string | null;
          payment_method?: string | null;
          seller_address?: string | null;
          seller_ai?: string | null;
          seller_name: string;
          seller_nif?: string | null;
          seller_nis?: string | null;
          seller_rc?: string | null;
          totals?: Json;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          buyer_address?: string | null;
          buyer_name?: string;
          buyer_nif?: string | null;
          buyer_nis?: string | null;
          buyer_rc?: string | null;
          created_at?: string;
          credit_of?: string | null;
          due_date?: string | null;
          id?: string;
          invoice_date?: string;
          invoice_number?: string;
          invoice_type?: string;
          lines?: Json;
          nature?: string;
          notes?: string | null;
          payment_method?: string | null;
          seller_address?: string | null;
          seller_ai?: string | null;
          seller_name?: string;
          seller_nif?: string | null;
          seller_nis?: string | null;
          seller_rc?: string | null;
          totals?: Json;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tax_invoices_credit_of_fkey";
            columns: ["credit_of"];
            isOneToOne: false;
            referencedRelation: "tax_invoices";
            referencedColumns: ["id"];
          },
        ];
      };
      tax_legal_documents: {
        Row: {
          category: string;
          content: string;
          created_at: string;
          id: string;
          is_published: boolean;
          keywords: string[] | null;
          title: string;
          year: number | null;
        };
        Insert: {
          category: string;
          content: string;
          created_at?: string;
          id?: string;
          is_published?: boolean;
          keywords?: string[] | null;
          title: string;
          year?: number | null;
        };
        Update: {
          category?: string;
          content?: string;
          created_at?: string;
          id?: string;
          is_published?: boolean;
          keywords?: string[] | null;
          title?: string;
          year?: number | null;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      wilayas: {
        Row: {
          code: number;
          name_ar: string;
          name_en: string;
          name_fr: string;
        };
        Insert: {
          code: number;
          name_ar: string;
          name_en: string;
          name_fr: string;
        };
        Update: {
          code?: number;
          name_ar?: string;
          name_en?: string;
          name_fr?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      account_totals: {
        Args: { p_from: string; p_owner: string; p_to: string };
        Returns: {
          account_code: string;
          credit: number;
          debit: number;
        }[];
      };
      activity_line: {
        Args: { a: unknown };
        Returns: string;
      };
      can_write_room: {
        Args: { _assignee?: string; _room: string };
        Returns: boolean;
      };
      check_activity: {
        Args: { p_owner: string };
        Returns: {
          broken_at: string;
          lines: number;
        }[];
      };
      check_seals: {
        Args: { p_owner: string };
        Returns: {
          intact: boolean;
          period_month: number;
          period_year: number;
          seal: string;
        }[];
      };
      community_stats: {
        Args: { _posts: string[] };
        Returns: {
          likes: number;
          post_id: string;
          replies: number;
          votes: number[];
        }[];
      };
      create_room: {
        Args: { p_invitees: string[]; p_room: Json };
        Returns: string;
      };
      delete_email: {
        Args: { message_id: number; queue_name: string };
        Returns: boolean;
      };
      enqueue_email: {
        Args: { payload: Json; queue_name: string };
        Returns: number;
      };
      has_client_access: {
        Args: { _owner: string };
        Returns: boolean;
      };
      has_role: {
        Args: { _role: Database["public"]["Enums"]["app_role"]; _user_id: string };
        Returns: boolean;
      };
      is_document_owner: {
        Args: { _doc: string };
        Returns: boolean;
      };
      is_document_shared_with_me: {
        Args: { _doc: string };
        Returns: boolean;
      };
      is_room_member: {
        Args: { _room: string };
        Returns: boolean;
      };
      month_seal: {
        Args: { p_before: string; p_month: number; p_owner: string; p_year: number };
        Returns: string;
      };
      move_to_dlq: {
        Args: { dlq_name: string; message_id: number; payload: Json; source_queue: string };
        Returns: number;
      };
      notify_user: {
        Args: {
          p_body?: string;
          p_link?: string;
          p_title: string;
          p_type?: string;
          p_user_id: string;
        };
        Returns: string;
      };
      open_months: {
        Args: { p_owner: string; p_to: string };
        Returns: {
          period_month: number;
          period_year: number;
        }[];
      };
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number };
        Returns: {
          message: Json;
          msg_id: number;
          read_ct: number;
        }[];
      };
      record_practice: {
        Args: { _correct: boolean; _topic: string };
        Returns: unknown;
      };
      replace_source_entry: {
        Args: {
          p_entry: Json;
          p_lines: Json;
          p_owner: string;
          p_source_id: string;
          p_source_key: string;
          p_source_type: string;
        };
        Returns: string;
      };
      return_assistant_use: {
        Args: { _user: string };
        Returns: undefined;
      };
      room_allows: {
        Args: { _room: string; _user: string };
        Returns: boolean;
      };
      supervises: {
        Args: { _owner: string };
        Returns: boolean;
      };
      take_assistant_use: {
        Args: { _limit: number; _user: string };
        Returns: boolean;
      };
      voice_leave: {
        Args: { _session: string };
        Returns: undefined;
      };
      voice_present: {
        Args: { _room: string };
        Returns: string[];
      };
      voice_send: {
        Args: { _payload: Json; _room: string; _session: string; _to: string };
        Returns: boolean;
      };
      voice_sync: {
        Args: { _join?: boolean; _muted: boolean; _room: string; _session: string };
        Returns: Json;
      };
    };
    Enums: {
      account_type: "enterprise" | "professional" | "academic" | "investor";
      app_role: "admin" | "user" | "instructor";
      opportunity_recommendation: "go" | "hold" | "no_go" | "pending";
      opportunity_status: "screening" | "due_diligence" | "negotiation" | "closed" | "passed";
      risk_level: "low" | "medium" | "high" | "critical";
      risk_status: "open" | "mitigating" | "closed";
      subscription_plan: "free" | "monthly" | "annual";
      subscription_status: "trialing" | "active" | "past_due" | "canceled";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      account_type: ["enterprise", "professional", "academic", "investor"],
      app_role: ["admin", "user", "instructor"],
      opportunity_recommendation: ["go", "hold", "no_go", "pending"],
      opportunity_status: ["screening", "due_diligence", "negotiation", "closed", "passed"],
      risk_level: ["low", "medium", "high", "critical"],
      risk_status: ["open", "mitigating", "closed"],
      subscription_plan: ["free", "monthly", "annual"],
      subscription_status: ["trialing", "active", "past_due", "canceled"],
    },
  },
} as const;

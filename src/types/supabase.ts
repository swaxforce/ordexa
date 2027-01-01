export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          is_active: boolean
          id: string
          email: string
          full_name: string | null
          avatar_url: string | null
          role: string
          is_platform_admin: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          is_active?: boolean
          id: string
          email: string
          full_name?: string | null
          avatar_url?: string | null
          role?: string
          is_platform_admin?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          is_active?: boolean
          id?: string
          email?: string
          full_name?: string | null
          avatar_url?: string | null
          role?: string
          is_platform_admin?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      organizations: {
        Row: {
          id: string
          name: string
          settings: Json | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          settings?: Json | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          settings?: Json | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      branches: {
        Row: {
          id: string
          organization_id: string
          name: string
          slug: string
          description: string | null
          address: string | null
          phone: string | null
          email: string | null
          logo_url: string | null
          cover_image_url: string | null
          currency: string
          tax_rate: number
          show_tax: boolean
          is_active: boolean
          is_paid: boolean
          settings: Json | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          name: string
          slug: string
          description?: string | null
          address?: string | null
          phone?: string | null
          email?: string | null
          logo_url?: string | null
          cover_image_url?: string | null
          currency?: string
          tax_rate?: number
          show_tax?: boolean
          is_active?: boolean
          is_paid?: boolean
          settings?: Json | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          name?: string
          slug?: string
          description?: string | null
          address?: string | null
          phone?: string | null
          email?: string | null
          logo_url?: string | null
          cover_image_url?: string | null
          currency?: string
          tax_rate?: number
          show_tax?: boolean
          is_active?: boolean
          is_paid?: boolean
          settings?: Json | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "branches_organization_id_fkey"
            columns: ["organization_id"]
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          }
        ]
      }
      organization_memberships: {
        Row: {
          id: string
          organization_id: string
          profile_id: string
          role: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          profile_id: string
          role: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          profile_id?: string
          role?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_memberships_organization_id_fkey"
            columns: ["organization_id"]
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_memberships_profile_id_fkey"
            columns: ["profile_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          }
        ]
      }
      branch_memberships: {
        Row: {
          id: string
          branch_id: string
          profile_id: string
          role: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          branch_id: string
          profile_id: string
          role: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          branch_id?: string
          profile_id?: string
          role?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "branch_memberships_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "branch_memberships_profile_id_fkey"
            columns: ["profile_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          }
        ]
      }
      categories: {
        Row: {
          id: string
          branch_id: string
          name: string
          description: string | null
          sort_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          branch_id: string
          name: string
          description?: string | null
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          branch_id?: string
          name?: string
          description?: string | null
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          }
        ]
      }
      products: {
        Row: {
          id: string
          branch_id: string
          category_id: string | null
          name: string
          description: string | null
          price: number
          image_url: string | null
          is_available: boolean
          is_featured: boolean
          sort_order: number
          icon: string
          stock: number | null
          department: string | null
          stock_quantity: number
          min_stock_threshold: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          branch_id: string
          category_id?: string | null
          name: string
          description?: string | null
          price: number
          image_url?: string | null
          is_available?: boolean
          is_featured?: boolean
          sort_order?: number
          icon?: string
          stock?: number | null
          department?: string | null
          stock_quantity?: number
          min_stock_threshold?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          branch_id?: string
          category_id?: string | null
          name?: string
          description?: string | null
          price?: number
          image_url?: string | null
          is_available?: boolean
          is_featured?: boolean
          sort_order?: number
          icon?: string
          stock?: number | null
          department?: string | null
          stock_quantity?: number
          min_stock_threshold?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            referencedRelation: "categories"
            referencedColumns: ["id"]
          }
        ]
      }
      tables: {
        Row: {
          is_occupied: boolean
          id: string
          organization_id: string
          branch_id: string
          table_number: string
          name: string | null
          capacity: number
          location: string
          public_token: string
          qr_token: string | null
          is_active: boolean
          archived_at: string | null
          archived_by: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          is_occupied?: boolean
          id?: string
          organization_id: string
          branch_id: string
          table_number: string
          name?: string | null
          capacity?: number
          location?: string
          public_token: string
          qr_token?: string | null
          is_active?: boolean
          archived_at?: string | null
          archived_by?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          is_occupied?: boolean
          id?: string
          organization_id?: string
          branch_id?: string
          table_number?: string
          name?: string | null
          capacity?: number
          location?: string
          public_token?: string
          qr_token?: string | null
          is_active?: boolean
          archived_at?: string | null
          archived_by?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tables_organization_id_fkey"
            columns: ["organization_id"]
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tables_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          }
        ]
      }
      orders: {
        Row: {
          coupon_code: string | null
          completed_at: string | null
          id: string
          branch_id: string
          table_id: string | null
          order_number: string
          status: string
          total_amount: number
          tax_amount: number
          discount_amount: number
          final_amount: number
          payment_status: string
          payment_method: string | null
          customer_name: string | null
          customer_phone: string | null
          special_requests: string | null
          is_takeaway: boolean
          deleted_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          coupon_code?: string | null
          completed_at?: string | null
          id?: string
          branch_id: string
          table_id?: string | null
          order_number: string
          status?: string
          total_amount: number
          tax_amount?: number
          discount_amount?: number
          final_amount: number
          payment_status?: string
          payment_method?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          special_requests?: string | null
          is_takeaway?: boolean
          deleted_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          coupon_code?: string | null
          completed_at?: string | null
          id?: string
          branch_id?: string
          table_id?: string | null
          order_number?: string
          status?: string
          total_amount?: number
          tax_amount?: number
          discount_amount?: number
          final_amount?: number
          payment_status?: string
          payment_method?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          special_requests?: string | null
          is_takeaway?: boolean
          deleted_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_table_id_fkey"
            columns: ["table_id"]
            referencedRelation: "tables"
            referencedColumns: ["id"]
          }
        ]
      }
      order_items: {
        Row: {
          id: string
          branch_id: string
          order_id: string
          product_id: string
          quantity: number
          unit_price: number
          total_price: number
          options: Json | null
          special_instructions: string | null
          status: string
          product_department: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          branch_id: string
          order_id: string
          product_id: string
          quantity: number
          unit_price: number
          total_price: number
          options?: Json | null
          special_instructions?: string | null
          status?: string
          product_department?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          branch_id?: string
          order_id?: string
          product_id?: string
          quantity?: number
          unit_price?: number
          total_price?: number
          options?: Json | null
          special_instructions?: string | null
          status?: string
          product_department?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            referencedRelation: "products"
            referencedColumns: ["id"]
          }
        ]
      }
      service_calls: {
        Row: {
          id: string
          branch_id: string
          table_id: string | null
          type: string
          status: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          branch_id: string
          table_id?: string | null
          type: string
          status?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          branch_id?: string
          table_id?: string | null
          type?: string
          status?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_calls_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_calls_table_id_fkey"
            columns: ["table_id"]
            referencedRelation: "tables"
            referencedColumns: ["id"]
          }
        ]
      }
      notifications: {
        Row: {
          id: string
          branch_id: string
          title: string
          message: string
          type: string
          is_read: boolean
          created_at: string
        }
        Insert: {
          id?: string
          branch_id: string
          title: string
          message: string
          type: string
          is_read?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          branch_id?: string
          title?: string
          message?: string
          type?: string
          is_read?: boolean
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          }
        ]
      }
      campaigns: {
        Row: {
          icon: string | null
          discount_price: number | null
          sort_order: number
          id: string
          branch_id: string
          title: string
          description: string | null
          image_url: string | null
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          icon?: string | null
          discount_price?: number | null
          sort_order?: number
          id?: string
          branch_id: string
          title: string
          description?: string | null
          image_url?: string | null
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          icon?: string | null
          discount_price?: number | null
          sort_order?: number
          id?: string
          branch_id?: string
          title?: string
          description?: string | null
          image_url?: string | null
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          }
        ]
      }
      coupons: {
        Row: {
          discount_type: string
          max_discount_amount: number | null
          id: string
          branch_id: string
          code: string
          discount_amount: number
          min_order_amount: number
          max_usages: number
          usages_count: number
          is_active: boolean
          expiry_date: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          discount_type?: string
          max_discount_amount?: number | null
          id?: string
          branch_id: string
          code: string
          discount_amount: number
          min_order_amount?: number
          max_usages?: number
          usages_count?: number
          is_active?: boolean
          expiry_date?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          discount_type?: string
          max_discount_amount?: number | null
          id?: string
          branch_id?: string
          code?: string
          discount_amount?: number
          min_order_amount?: number
          max_usages?: number
          usages_count?: number
          is_active?: boolean
          expiry_date?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coupons_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          }
        ]
      }
      reviews: {
        Row: {
          id: string
          branch_id: string
          order_id: string | null
          rating: number
          comment: string | null
          created_at: string
        }
        Insert: {
          id?: string
          branch_id: string
          order_id?: string | null
          rating: number
          comment?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          branch_id?: string
          order_id?: string | null
          rating?: number
          comment?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_order_id_fkey"
            columns: ["order_id"]
            referencedRelation: "orders"
            referencedColumns: ["id"]
          }
        ]
      }
      order_history: {
        Row: {
          id: string
          branch_id: string
          order_id: string | null
          table_id: string | null
          status: string
          total_amount: number
          payment_method: string | null
          payment_status: string | null
          completed_at: string
        }
        Insert: {
          id?: string
          branch_id: string
          order_id?: string | null
          table_id?: string | null
          status: string
          total_amount: number
          payment_method?: string | null
          payment_status?: string | null
          completed_at?: string
        }
        Update: {
          id?: string
          branch_id?: string
          order_id?: string | null
          table_id?: string | null
          status?: string
          total_amount?: number
          payment_method?: string | null
          payment_status?: string | null
          completed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_history_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          }
        ]
      }
      monthly_revenue: {
        Row: {
          id: string
          branch_id: string
          year: number
          month: number
          total_revenue: number
          total_orders: number
          average_order_value: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          branch_id: string
          year: number
          month: number
          total_revenue?: number
          total_orders?: number
          average_order_value?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          branch_id?: string
          year?: number
          month?: number
          total_revenue?: number
          total_orders?: number
          average_order_value?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "monthly_revenue_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          }
        ]
      }
      stations: {
        Row: {
          id: string
          branch_id: string
          name: string
          type: string
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          branch_id: string
          name: string
          type: string
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          branch_id?: string
          name?: string
          type?: string
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stations_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          }
        ]
      }
      payments: {
        Row: {
          id: string
          branch_id: string
          order_id: string
          amount: number
          method: string
          status: string
          transaction_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          branch_id: string
          order_id: string
          amount: number
          method: string
          status?: string
          transaction_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          branch_id?: string
          order_id?: string
          amount?: number
          method?: string
          status?: string
          transaction_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            referencedRelation: "orders"
            referencedColumns: ["id"]
          }
        ]
      }
      stock_items: {
        Row: {
          id: string
          branch_id: string
          name: string
          unit: string
          current_quantity: number
          min_quantity: number
          max_quantity: number | null
          cost_per_unit: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          branch_id: string
          name: string
          unit: string
          current_quantity?: number
          min_quantity?: number
          max_quantity?: number | null
          cost_per_unit?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          branch_id?: string
          name?: string
          unit?: string
          current_quantity?: number
          min_quantity?: number
          max_quantity?: number | null
          cost_per_unit?: number | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_items_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          }
        ]
      }
      stock_movements: {
        Row: {
          id: string
          branch_id: string
          stock_item_id: string
          movement_type: string
          quantity: number
          reason: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          branch_id: string
          stock_item_id: string
          movement_type: string
          quantity: number
          reason?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          branch_id?: string
          stock_item_id?: string
          movement_type?: string
          quantity?: number
          reason?: string | null
          created_by?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_branch_id_fkey"
            columns: ["branch_id"]
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_stock_item_id_fkey"
            columns: ["stock_item_id"]
            referencedRelation: "stock_items"
            referencedColumns: ["id"]
          }
        ]
      }
      platform_audit_logs: {
        Row: {
          id: string
          actor_id: string | null
          actor_email: string | null
          action: string
          target_type: string | null
          target_id: string | null
          details: Json
          ip_address: string | null
          user_agent: string | null
          created_at: string
        }
        Insert: {
          id?: string
          actor_id?: string | null
          actor_email?: string | null
          action: string
          target_type?: string | null
          target_id?: string | null
          details?: Json
          ip_address?: string | null
          user_agent?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          actor_id?: string | null
          actor_email?: string | null
          action?: string
          target_type?: string | null
          target_id?: string | null
          details?: Json
          ip_address?: string | null
          user_agent?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          }
        ]
      }
    }
    Views: {}
    Functions: {
      get_public_menu: {
        Args: {
          p_table_token?: string
          p_branch_slug?: string
        }
        Returns: Json
      }
      place_order: {
        Args: {
          p_table_token: string
          p_items: Json
          p_special_requests?: string
          p_coupon_code?: string
        }
        Returns: Json
      }
      check_coupon: {
        Args: {
          p_table_token: string
          p_code: string
          p_subtotal: number
        }
        Returns: Json
      }
      get_order_status: {
        Args: {
          p_order_id: string
        }
        Returns: Json
      }
      request_service: {
        Args: {
          p_table_token: string
          p_type: string
        }
        Returns: Json
      }
      submit_review: {
        Args: {
          p_order_id: string
          p_rating: number
          p_comment?: string
        }
        Returns: Json
      }
      close_order: {
        Args: {
          p_order_id: string
          p_payment_method: string
        }
        Returns: Json
      }
      set_order_item_quantity: {
        Args: {
          p_item_id: string
          p_quantity: number
        }
        Returns: Json
      }
      create_organization_with_branch: {
        Args: {
          p_organization_name: string
          p_branch_name: string
          p_branch_slug: string
          p_owner_email: string
          p_owner_full_name: string
          p_table_count?: number
        }
        Returns: Json
      }
    }
    Enums: {}
    CompositeTypes: {}
  }
}

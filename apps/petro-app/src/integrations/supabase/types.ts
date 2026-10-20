export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          id: string
          setting_key: string
          setting_value: Json
          updated_at: string | null
        }
        Insert: {
          id?: string
          setting_key: string
          setting_value: Json
          updated_at?: string | null
        }
        Update: {
          id?: string
          setting_key?: string
          setting_value?: Json
          updated_at?: string | null
        }
        Relationships: []
      }
      banned_words: {
        Row: {
          created_at: string | null
          id: string
          word: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          word: string
        }
        Update: {
          created_at?: string | null
          id?: string
          word?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          created_at: string
          id: string
          message: string
          sender_name: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          message: string
          sender_name?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          sender_name?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      football_arrivals: {
        Row: {
          device_id: string
          eta_minutes: number | null
          gathering_id: string
          id: string
          player_name: string | null
          status: string
          updated_at: string
        }
        Insert: {
          device_id: string
          eta_minutes?: number | null
          gathering_id: string
          id?: string
          player_name?: string | null
          status: string
          updated_at?: string
        }
        Update: {
          device_id?: string
          eta_minutes?: number | null
          gathering_id?: string
          id?: string
          player_name?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "football_arrivals_gathering_id_fkey"
            columns: ["gathering_id"]
            isOneToOne: false
            referencedRelation: "football_gatherings"
            referencedColumns: ["id"]
          },
        ]
      }
      football_calls: {
        Row: {
          captain_device_id: string
          captain_name: string | null
          created_at: string
          gathering_id: string
          id: string
          kind: string
          message: string | null
        }
        Insert: {
          captain_device_id: string
          captain_name?: string | null
          created_at?: string
          gathering_id: string
          id?: string
          kind?: string
          message?: string | null
        }
        Update: {
          captain_device_id?: string
          captain_name?: string | null
          created_at?: string
          gathering_id?: string
          id?: string
          kind?: string
          message?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "football_calls_gathering_id_fkey"
            columns: ["gathering_id"]
            isOneToOne: false
            referencedRelation: "football_gatherings"
            referencedColumns: ["id"]
          },
        ]
      }
      football_fields: {
        Row: {
          created_at: string
          id: string
          location: string | null
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          location?: string | null
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          location?: string | null
          name?: string
        }
        Relationships: []
      }
      football_gatherings: {
        Row: {
          announced_at: string | null
          created_at: string
          created_by: string | null
          expires_at: string | null
          field_id: string
          gathering_time: string
          id: string
          is_full: boolean
          max_players: number
          shift_type: string
          shift_group: string | null
          status: string
        }
        Insert: {
          announced_at?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          field_id: string
          gathering_time: string
          id?: string
          is_full?: boolean
          max_players?: number
          shift_group?: string | null
          shift_type: string
          status?: string
        }
        Update: {
          announced_at?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          field_id?: string
          gathering_time?: string
          id?: string
          is_full?: boolean
          max_players?: number
          shift_group?: string | null
          shift_type?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "football_gatherings_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "football_fields"
            referencedColumns: ["id"]
          },
        ]
      }
      football_registrations: {
        Row: {
          created_at: string
          device_id: string
          field_id: string
          id: string
          player_name: string | null
          shift_type: string
        }
        Insert: {
          created_at?: string
          device_id: string
          field_id: string
          id?: string
          player_name?: string | null
          shift_type: string
        }
        Update: {
          created_at?: string
          device_id?: string
          field_id?: string
          id?: string
          player_name?: string | null
          shift_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "football_registrations_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "football_fields"
            referencedColumns: ["id"]
          },
        ]
      }
      football_settings: {
        Row: {
          created_at: string
          field_id: string | null
          id: string
          is_active: boolean
          notification_days: string[] | null
          notification_message: string | null
          play_time: string
          reminder_minutes: number
          target_shifts: string[] | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          field_id?: string | null
          id?: string
          is_active?: boolean
          notification_days?: string[] | null
          notification_message?: string | null
          play_time?: string
          reminder_minutes?: number
          target_shifts?: string[] | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          field_id?: string | null
          id?: string
          is_active?: boolean
          notification_days?: string[] | null
          notification_message?: string | null
          play_time?: string
          reminder_minutes?: number
          target_shifts?: string[] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "football_settings_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "football_fields"
            referencedColumns: ["id"]
          },
        ]
      }
      football_subscriptions: {
        Row: {
          created_at: string
          device_id: string
          field_id: string | null
          id: string
          is_active: boolean
          player_name: string | null
          shift_group: string
        }
        Insert: {
          created_at?: string
          device_id: string
          field_id?: string | null
          id?: string
          is_active?: boolean
          player_name?: string | null
          shift_group: string
        }
        Update: {
          created_at?: string
          device_id?: string
          field_id?: string | null
          id?: string
          is_active?: boolean
          player_name?: string | null
          shift_group?: string
        }
        Relationships: [
          {
            foreignKeyName: "football_subscriptions_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "football_fields"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
          provider: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          provider?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          provider?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      public_holidays: {
        Row: {
          created_at: string | null
          end_date: string
          id: string
          is_active: boolean | null
          start_date: string
          title: string
          type: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          end_date: string
          id?: string
          is_active?: boolean | null
          start_date: string
          title: string
          type?: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          end_date?: string
          id?: string
          is_active?: boolean | null
          start_date?: string
          title?: string
          type?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string | null
          created_at: string | null
          device_id: string
          endpoint: string | null
          id: string
          is_active: boolean | null
          p256dh: string | null
          player_name: string | null
          shift_group: string | null
          subscription_type: string
          token: string | null
          updated_at: string | null
        }
        Insert: {
          auth?: string | null
          created_at?: string | null
          device_id: string
          endpoint?: string | null
          id?: string
          is_active?: boolean | null
          p256dh?: string | null
          player_name?: string | null
          shift_group?: string | null
          subscription_type: string
          token?: string | null
          updated_at?: string | null
        }
        Update: {
          auth?: string | null
          created_at?: string | null
          device_id?: string
          endpoint?: string | null
          id?: string
          is_active?: boolean | null
          p256dh?: string | null
          player_name?: string | null
          shift_group?: string | null
          subscription_type?: string
          token?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      salary_dates: {
        Row: {
          day: number
          id: string
          month: number
          updated_at: string | null
        }
        Insert: {
          day: number
          id?: string
          month: number
          updated_at?: string | null
        }
        Update: {
          day?: number
          id?: string
          month?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      scheduled_football_notifications: {
        Row: {
          created_at: string
          field_id: string
          frequency: string
          id: string
          is_sent: boolean
          notification_message: string | null
          play_time: string
          scheduled_date: string
          target_shift: string
        }
        Insert: {
          created_at?: string
          field_id: string
          frequency?: string
          id?: string
          is_sent?: boolean
          notification_message?: string | null
          play_time?: string
          scheduled_date: string
          target_shift: string
        }
        Update: {
          created_at?: string
          field_id?: string
          frequency?: string
          id?: string
          is_sent?: boolean
          notification_message?: string | null
          play_time?: string
          scheduled_date?: string
          target_shift?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_football_notifications_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "football_fields"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_settings: {
        Row: {
          created_at: string | null
          group_name: string
          id: string
          offset_days: number
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          group_name: string
          id?: string
          offset_days?: number
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          group_name?: string
          id?: string
          offset_days?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          field_id: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          shift_group: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          field_id?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          shift_group?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          field_id?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          shift_group?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_field_id_fkey"
            columns: ["field_id"]
            isOneToOne: false
            referencedRelation: "football_fields"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: { _role: Database["public"]["Enums"]["app_role"] }
        Returns: boolean
      }
      grant_role_by_email: {
        Args: { _email: string; _role: Database["public"]["Enums"]["app_role"] }
        Returns: undefined
      }
      revoke_role_by_email: {
        Args: { _email: string; _role: Database["public"]["Enums"]["app_role"] }
        Returns: undefined
      }
      list_role_holders: {
        Args: Record<PropertyKey, never>
        Returns: { email: string; role: Database["public"]["Enums"]["app_role"]; active: boolean }[]
      }
      is_captain_of: { Args: { _field_id: string }; Returns: boolean }
      is_captain_of_gathering: {
        Args: { _gathering_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "captain" | "moderator" | "lead_captain" | "calendar_editor" | "payroll_editor"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "captain", "moderator", "lead_captain", "calendar_editor", "payroll_editor"],
    },
  },
} as const


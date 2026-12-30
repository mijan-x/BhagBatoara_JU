// Generated from supabase/migrations. Do not edit by hand.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      allocations: {
        Row: {
          asset_id: string
          heir_id: string
          proposal_id: string
        }
        ComputedFields: never
        Insert: {
          asset_id: string
          heir_id: string
          proposal_id: string
        }
        Update: {
          asset_id?: string
          heir_id?: string
          proposal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "allocations_asset_id_fkey"
            columns: ["asset_id"]
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "allocations_heir_id_fkey"
            columns: ["heir_id"]
            referencedRelation: "heirs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "allocations_proposal_id_fkey"
            columns: ["proposal_id"]
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      assets: {
        Row: {
          area_decimal: number | null
          case_id: string
          confirmed: boolean
          dag_no: string | null
          id: string
          name: string
          photo_path: string | null
          position: number
          source: Database["public"]["Enums"]["asset_source"]
          type: Database["public"]["Enums"]["asset_type"]
        }
        ComputedFields: never
        Insert: {
          area_decimal?: number | null
          case_id: string
          confirmed?: boolean
          dag_no?: string | null
          id?: string
          name: string
          photo_path?: string | null
          position: number
          source?: Database["public"]["Enums"]["asset_source"]
          type: Database["public"]["Enums"]["asset_type"]
        }
        Update: {
          area_decimal?: number | null
          case_id?: string
          confirmed?: boolean
          dag_no?: string | null
          id?: string
          name?: string
          photo_path?: string | null
          position?: number
          source?: Database["public"]["Enums"]["asset_source"]
          type?: Database["public"]["Enums"]["asset_type"]
        }
        Relationships: [
          {
            foreignKeyName: "assets_case_id_fkey"
            columns: ["case_id"]
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      cases: {
        Row: {
          id: string
          mediator_id: string
          precheck_passed_at: string | null
          status: Database["public"]["Enums"]["case_status"]
          title: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          mediator_id: string
          precheck_passed_at?: string | null
          status?: Database["public"]["Enums"]["case_status"]
          title: string
        }
        Update: {
          id?: string
          mediator_id?: string
          precheck_passed_at?: string | null
          status?: Database["public"]["Enums"]["case_status"]
          title?: string
        }
        Relationships: []
      }
      events: {
        Row: {
          action: string
          actor_id: string | null
          case_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          case_id: string
          created_at?: string
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          case_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_case_id_fkey"
            columns: ["case_id"]
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      heirs: {
        Row: {
          case_id: string
          display_name: string
          id: string
          position: number
          relation: Database["public"]["Enums"]["heir_relation"]
          share_confirmed_at: string | null
          share_den: number | null
          share_num: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          case_id: string
          display_name: string
          id?: string
          position: number
          relation: Database["public"]["Enums"]["heir_relation"]
          share_confirmed_at?: string | null
          share_den?: number | null
          share_num?: number | null
          user_id?: string | null
        }
        Update: {
          case_id?: string
          display_name?: string
          id?: string
          position?: number
          relation?: Database["public"]["Enums"]["heir_relation"]
          share_confirmed_at?: string | null
          share_den?: number | null
          share_num?: number | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "heirs_case_id_fkey"
            columns: ["case_id"]
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
        ]
      }
      invites: {
        Row: {
          heir_id: string
          token_hash: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          heir_id: string
          token_hash: string
          used_at?: string | null
        }
        Update: {
          heir_id?: string
          token_hash?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invites_heir_id_fkey"
            columns: ["heir_id"]
            referencedRelation: "heirs"
            referencedColumns: ["id"]
          },
        ]
      }
      proposals: {
        Row: {
          explanation_bn: string | null
          id: string
          input_hash: string
          round_id: string
          total_cash: number
          type: Database["public"]["Enums"]["proposal_type"]
        }
        ComputedFields: never
        Insert: {
          explanation_bn?: string | null
          id?: string
          input_hash: string
          round_id: string
          total_cash: number
          type: Database["public"]["Enums"]["proposal_type"]
        }
        Update: {
          explanation_bn?: string | null
          id?: string
          input_hash?: string
          round_id?: string
          total_cash?: number
          type?: Database["public"]["Enums"]["proposal_type"]
        }
        Relationships: [
          {
            foreignKeyName: "proposals_round_id_fkey"
            columns: ["round_id"]
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      rounds: {
        Row: {
          case_id: string
          id: string
          number: number
          status: Database["public"]["Enums"]["round_status"]
          voting_proposal_id: string | null
        }
        ComputedFields: never
        Insert: {
          case_id: string
          id?: string
          number: number
          status?: Database["public"]["Enums"]["round_status"]
          voting_proposal_id?: string | null
        }
        Update: {
          case_id?: string
          id?: string
          number?: number
          status?: Database["public"]["Enums"]["round_status"]
          voting_proposal_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rounds_case_id_fkey"
            columns: ["case_id"]
            referencedRelation: "cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rounds_voting_proposal_fkey"
            columns: ["voting_proposal_id", "id"]
            referencedRelation: "proposals"
            referencedColumns: ["id", "round_id"]
          },
        ]
      }
      transfers: {
        Row: {
          amount: number
          heir_id: string
          proposal_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          heir_id: string
          proposal_id: string
        }
        Update: {
          amount?: number
          heir_id?: string
          proposal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transfers_heir_id_fkey"
            columns: ["heir_id"]
            referencedRelation: "heirs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfers_proposal_id_fkey"
            columns: ["proposal_id"]
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      valuations: {
        Row: {
          amount: number
          asset_id: string
          heir_id: string
          round_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          asset_id: string
          heir_id: string
          round_id: string
        }
        Update: {
          amount?: number
          asset_id?: string
          heir_id?: string
          round_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "valuations_asset_id_fkey"
            columns: ["asset_id"]
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "valuations_heir_id_fkey"
            columns: ["heir_id"]
            referencedRelation: "heirs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "valuations_round_id_fkey"
            columns: ["round_id"]
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      votes: {
        Row: {
          decision: Database["public"]["Enums"]["vote_decision"]
          heir_id: string
          proposal_id: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          decision: Database["public"]["Enums"]["vote_decision"]
          heir_id: string
          proposal_id: string
          reason?: string | null
        }
        Update: {
          decision?: Database["public"]["Enums"]["vote_decision"]
          heir_id?: string
          proposal_id?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "votes_heir_id_fkey"
            columns: ["heir_id"]
            referencedRelation: "heirs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "votes_proposal_id_fkey"
            columns: ["proposal_id"]
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_invite: {
        Args: { p_token_hash: string; p_user_id: string }
        Returns: string
      }
      cast_vote: {
        Args: {
          p_decision: Database["public"]["Enums"]["vote_decision"]
          p_heir_id: string
          p_proposal_id: string
          p_reason: string
        }
        Returns: Json
      }
      create_case: {
        Args: { p_heirs: Json; p_mediator_id: string; p_title: string }
        Returns: Json
      }
      put_to_vote: {
        Args: { p_proposal_id: string; p_round_id: string; p_user_id: string }
        Returns: undefined
      }
      save_options: {
        Args: {
          p_input_hash: string
          p_options: Json
          p_round_id: string
          p_user_id: string
          p_values: Json
        }
        Returns: string[]
      }
      save_valuations: {
        Args: { p_heir_id: string; p_round_id: string; p_values: Json }
        Returns: Json
      }
      start_first_round: {
        Args: { p_case_id: string; p_user_id: string }
        Returns: Json
      }
      take_request: {
        Args: { p_action: string; p_hourly_limit: number; p_user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      asset_source: "typed" | "ai_draft"
      asset_type:
        | "homestead"
        | "plot"
        | "agricultural"
        | "pond"
        | "flat"
        | "shop"
        | "other"
      case_status: "draft" | "active" | "agreed" | "stopped"
      heir_relation: "wife" | "husband" | "son" | "daughter" | "other"
      proposal_type: "highest_value" | "least_cash"
      round_status: "open" | "locked" | "voting" | "accepted" | "objected"
      vote_decision: "accept" | "object"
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
      asset_source: ["typed", "ai_draft"],
      asset_type: [
        "homestead",
        "plot",
        "agricultural",
        "pond",
        "flat",
        "shop",
        "other",
      ],
      case_status: ["draft", "active", "agreed", "stopped"],
      heir_relation: ["wife", "husband", "son", "daughter", "other"],
      proposal_type: ["highest_value", "least_cash"],
      round_status: ["open", "locked", "voting", "accepted", "objected"],
      vote_decision: ["accept", "object"],
    },
  },
} as const

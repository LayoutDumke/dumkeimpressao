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
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      clientes: {
        Row: {
          cidade: string | null
          created_at: string
          documento: string | null
          email: string | null
          empresa: string | null
          endereco: string | null
          id: string
          nome: string
          telefone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cidade?: string | null
          created_at?: string
          documento?: string | null
          email?: string | null
          empresa?: string | null
          endereco?: string | null
          id?: string
          nome: string
          telefone?: string | null
          updated_at?: string
        }
        Update: {
          cidade?: string | null
          created_at?: string
          documento?: string | null
          email?: string | null
          empresa?: string | null
          endereco?: string | null
          id?: string
          nome?: string
          telefone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      estoque_compras: {
        Row: {
          created_at: string
          data_compra: string
          fornecedor_id: string | null
          id: string
          item_id: string
          lote: string | null
          nota_fiscal: string | null
          quantidade: number
          usuario_id: string | null
          validade: string | null
          valor_unitario: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data_compra?: string
          fornecedor_id?: string | null
          id?: string
          item_id: string
          lote?: string | null
          nota_fiscal?: string | null
          quantidade: number
          usuario_id?: string | null
          validade?: string | null
          valor_unitario?: number
        }
        Update: {
          created_at?: string
          data_compra?: string
          fornecedor_id?: string | null
          id?: string
          item_id?: string
          lote?: string | null
          nota_fiscal?: string | null
          quantidade?: number
          usuario_id?: string | null
          validade?: string | null
          valor_unitario?: number
        }
        Relationships: [
          {
            foreignKeyName: "estoque_compras_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estoque_compras_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "estoque_itens"
            referencedColumns: ["id"]
          },
        ]
      }
      estoque_itens: {
        Row: {
          codigo: string | null
          comprimento_rolo: number | null
          created_at: string
          id: string
          largura_rolo: number | null
          material: Database["public"]["Enums"]["material_tipo"] | null
          minimo: number
          nome: string
          padrao: boolean
          perda_padrao: number
          quantidade: number
          unidade: string
          updated_at: string
          uso: string
        }
        ComputedFields: never
        Insert: {
          codigo?: string | null
          comprimento_rolo?: number | null
          created_at?: string
          id?: string
          largura_rolo?: number | null
          material?: Database["public"]["Enums"]["material_tipo"] | null
          minimo?: number
          nome: string
          padrao?: boolean
          perda_padrao?: number
          quantidade?: number
          unidade?: string
          updated_at?: string
          uso?: string
        }
        Update: {
          codigo?: string | null
          comprimento_rolo?: number | null
          created_at?: string
          id?: string
          largura_rolo?: number | null
          material?: Database["public"]["Enums"]["material_tipo"] | null
          minimo?: number
          nome?: string
          padrao?: boolean
          perda_padrao?: number
          quantidade?: number
          unidade?: string
          updated_at?: string
          uso?: string
        }
        Relationships: []
      }
      estoque_movimentos: {
        Row: {
          created_at: string
          id: string
          item_id: string
          motivo: string
          observacao: string | null
          quantidade: number
          servico_id: string | null
          tipo: string
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          motivo?: string
          observacao?: string | null
          quantidade: number
          servico_id?: string | null
          tipo: string
          usuario_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          motivo?: string
          observacao?: string | null
          quantidade?: number
          servico_id?: string | null
          tipo?: string
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "estoque_movimentos_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "estoque_itens"
            referencedColumns: ["id"]
          },
        ]
      }
      fornecedores: {
        Row: {
          contato: string | null
          created_at: string
          documento: string | null
          email: string | null
          id: string
          nome: string
          telefone: string | null
        }
        ComputedFields: never
        Insert: {
          contato?: string | null
          created_at?: string
          documento?: string | null
          email?: string | null
          id?: string
          nome: string
          telefone?: string | null
        }
        Update: {
          contato?: string | null
          created_at?: string
          documento?: string | null
          email?: string | null
          id?: string
          nome?: string
          telefone?: string | null
        }
        Relationships: []
      }
      maquinas: {
        Row: {
          ativo: boolean
          created_at: string
          descricao: string | null
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          descricao?: string | null
          id?: string
          nome: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          descricao?: string | null
          id?: string
          nome?: string
        }
        Relationships: []
      }
      operadores: {
        Row: {
          ativo: boolean
          created_at: string
          id: string
          nome: string
          telefone: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome: string
          telefone?: string | null
        }
        Update: {
          ativo?: boolean
          created_at?: string
          id?: string
          nome?: string
          telefone?: string | null
        }
        Relationships: []
      }
      placar_coca: {
        Row: {
          id: number
          quantidade: number
          updated_at: string
          visivel: boolean
        }
        ComputedFields: never
        Insert: {
          id?: number
          quantidade?: number
          updated_at?: string
          visivel?: boolean
        }
        Update: {
          id?: number
          quantidade?: number
          updated_at?: string
          visivel?: boolean
        }
        Relationships: []
      }
      profiles: {
        Row: {
          ativo: boolean
          created_at: string
          email: string | null
          id: string
          nome: string
          telefone: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          email?: string | null
          id: string
          nome?: string
          telefone?: string | null
        }
        Update: {
          ativo?: boolean
          created_at?: string
          email?: string | null
          id?: string
          nome?: string
          telefone?: string | null
        }
        Relationships: []
      }
      servico_baixas: {
        Row: {
          acao: string
          created_at: string
          id: string
          observacao: string | null
          quantidade: number | null
          servico_id: string
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          created_at?: string
          id?: string
          observacao?: string | null
          quantidade?: number | null
          servico_id: string
          usuario_id?: string | null
        }
        Update: {
          acao?: string
          created_at?: string
          id?: string
          observacao?: string | null
          quantidade?: number | null
          servico_id?: string
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "servico_baixas_servico_id_fkey"
            columns: ["servico_id"]
            isOneToOne: false
            referencedRelation: "servicos"
            referencedColumns: ["id"]
          },
        ]
      }
      servico_historico: {
        Row: {
          acao: string
          created_at: string
          detalhe: string | null
          id: string
          servico_id: string
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          created_at?: string
          detalhe?: string | null
          id?: string
          servico_id: string
          usuario_id?: string | null
        }
        Update: {
          acao?: string
          created_at?: string
          detalhe?: string | null
          id?: string
          servico_id?: string
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "servico_historico_servico_id_fkey"
            columns: ["servico_id"]
            isOneToOne: false
            referencedRelation: "servicos"
            referencedColumns: ["id"]
          },
        ]
      }
      servico_retrabalhos: {
        Row: {
          area_perdida: number
          concluido_at: string | null
          concluido_por: string | null
          consumo_estoque: number
          created_at: string
          folhas_por_unidade: number
          id: string
          item_id: string
          maquina_id: string | null
          modo: string
          motivo: string
          observacao: string | null
          quantidade: number
          servico_id: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          area_perdida: number
          concluido_at?: string | null
          concluido_por?: string | null
          consumo_estoque: number
          created_at?: string
          folhas_por_unidade?: number
          id?: string
          item_id: string
          maquina_id?: string | null
          modo: string
          motivo: string
          observacao?: string | null
          quantidade: number
          servico_id: string
          usuario_id: string
        }
        Update: {
          area_perdida?: number
          concluido_at?: string | null
          concluido_por?: string | null
          consumo_estoque?: number
          created_at?: string
          folhas_por_unidade?: number
          id?: string
          item_id?: string
          maquina_id?: string | null
          modo?: string
          motivo?: string
          observacao?: string | null
          quantidade?: number
          servico_id?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "servico_retrabalhos_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "estoque_itens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "servico_retrabalhos_maquina_id_fkey"
            columns: ["maquina_id"]
            isOneToOne: false
            referencedRelation: "maquinas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "servico_retrabalhos_servico_id_fkey"
            columns: ["servico_id"]
            isOneToOne: false
            referencedRelation: "servicos"
            referencedColumns: ["id"]
          },
        ]
      }
      servicos: {
        Row: {
          altura: number
          area: number | null
          arte_path: string | null
          cliente_id: string | null
          created_at: string
          created_by: string | null
          data_entrada: string
          data_entrega: string | null
          estoque_baixado: boolean
          estoque_consumido: number
          estoque_item_id: string | null
          fluxo_continuo: boolean
          hora_entrada: string
          id: string
          largura: number
          maquina_id: string | null
          material: Database["public"]["Enums"]["material_tipo"]
          material_outro: string | null
          numero_os: number | null
          numero_pedido: number
          observacao: string | null
          operador_id: string | null
          pausa_motivo: string | null
          pausado: boolean
          perda_estimada: number
          preview_path: string | null
          previsao_entrega: string | null
          prioridade: string
          processo: string
          quantidade: number
          quantidade_acabada: number
          quantidade_impressa: number
          status: Database["public"]["Enums"]["servico_status"]
          updated_at: string
          valor: number
          vendedor: string | null
        }
        ComputedFields: never
        Insert: {
          altura?: number
          area?: never
          arte_path?: string | null
          cliente_id?: string | null
          created_at?: string
          created_by?: string | null
          data_entrada?: string
          data_entrega?: string | null
          estoque_baixado?: boolean
          estoque_consumido?: number
          estoque_item_id?: string | null
          fluxo_continuo?: boolean
          hora_entrada?: string
          id?: string
          largura?: number
          maquina_id?: string | null
          material?: Database["public"]["Enums"]["material_tipo"]
          material_outro?: string | null
          numero_os?: number | null
          numero_pedido?: number
          observacao?: string | null
          operador_id?: string | null
          pausa_motivo?: string | null
          pausado?: boolean
          perda_estimada?: number
          preview_path?: string | null
          previsao_entrega?: string | null
          prioridade?: string
          processo?: string
          quantidade?: number
          quantidade_acabada?: number
          quantidade_impressa?: number
          status?: Database["public"]["Enums"]["servico_status"]
          updated_at?: string
          valor?: number
          vendedor?: string | null
        }
        Update: {
          altura?: number
          area?: never
          arte_path?: string | null
          cliente_id?: string | null
          created_at?: string
          created_by?: string | null
          data_entrada?: string
          data_entrega?: string | null
          estoque_baixado?: boolean
          estoque_consumido?: number
          estoque_item_id?: string | null
          fluxo_continuo?: boolean
          hora_entrada?: string
          id?: string
          largura?: number
          maquina_id?: string | null
          material?: Database["public"]["Enums"]["material_tipo"]
          material_outro?: string | null
          numero_os?: number | null
          numero_pedido?: number
          observacao?: string | null
          operador_id?: string | null
          pausa_motivo?: string | null
          pausado?: boolean
          perda_estimada?: number
          preview_path?: string | null
          previsao_entrega?: string | null
          prioridade?: string
          processo?: string
          quantidade?: number
          quantidade_acabada?: number
          quantidade_impressa?: number
          status?: Database["public"]["Enums"]["servico_status"]
          updated_at?: string
          valor?: number
          vendedor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "servicos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "servicos_estoque_item_id_fkey"
            columns: ["estoque_item_id"]
            isOneToOne: false
            referencedRelation: "estoque_itens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "servicos_maquina_id_fkey"
            columns: ["maquina_id"]
            isOneToOne: false
            referencedRelation: "maquinas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "servicos_operador_id_fkey"
            columns: ["operador_id"]
            isOneToOne: false
            referencedRelation: "operadores"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      acao_impressor: {
        Args: {
          _acao: string
          _motivo?: string
          _quantidade?: number
          _servico: string
          _status?: Database["public"]["Enums"]["servico_status"]
          _versao: string
        }
        Returns: undefined
      }
      concluir_retrabalho: { Args: { _id: string }; Returns: undefined }
      consumo_bobina: {
        Args: { _h: number; _n: number; _rolo: number; _w: number }
        Returns: number
      }
      desvincular_os: { Args: { _servico_id: string }; Returns: number }
      excluir_pedido: {
        Args: {
          _os_inteira?: boolean
          _quantidade_esperada?: number
          _servico: string
        }
        Returns: number
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      pode_editar: { Args: { _uid: string }; Returns: boolean }
      registrar_retrabalho: {
        Args: {
          _folhas: number
          _maquina?: string
          _modo: string
          _motivo: string
          _observacao?: string
          _quantidade: number
          _servico: string
        }
        Returns: string
      }
      usuario_ativo: { Args: { _uid: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "operador" | "visualizador"
      material_tipo:
        | "lona"
        | "adesivo"
        | "banner"
        | "pvc"
        | "acm"
        | "papel"
        | "outro"
      servico_status:
        | "entrada"
        | "arte"
        | "impressao"
        | "acabamento"
        | "conferencia"
        | "entregue"
        | "cancelado"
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
      app_role: ["admin", "operador", "visualizador"],
      material_tipo: [
        "lona",
        "adesivo",
        "banner",
        "pvc",
        "acm",
        "papel",
        "outro",
      ],
      servico_status: [
        "entrada",
        "arte",
        "impressao",
        "acabamento",
        "conferencia",
        "entregue",
        "cancelado",
      ],
    },
  },
} as const

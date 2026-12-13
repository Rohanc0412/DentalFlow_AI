
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ai_extractions": {
                  Row: {
                    "clinic_id": string,"created_at": string,"document_id": string,"document_job_id": string | null,"estimated_cost_micro_usd": number | null,"id": string,"input_tokens": number | null,"model": string,"original_result": NonNullable<Json>,"output_tokens": number | null,"processing_ms": number | null,"prompt_version": string,"provider": string | null,"review_status": Database["public"]['Enums']["extraction_review_status"],"reviewed_at": string | null,"reviewed_by": string | null,"revision": number,"schema_version": string | null,"used_fallback": boolean,"validation_flags": NonNullable<Json>,"verified_correction": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"created_at"?: string,"document_id": string,"document_job_id"?: string | null,"estimated_cost_micro_usd"?: number | null,"id"?: string,"input_tokens"?: number | null,"model": string,"original_result": NonNullable<Json>,"output_tokens"?: number | null,"processing_ms"?: number | null,"prompt_version": string,"provider"?: string | null,"review_status"?: Database["public"]['Enums']["extraction_review_status"],"reviewed_at"?: string | null,"reviewed_by"?: string | null,"revision"?: number,"schema_version"?: string | null,"used_fallback"?: boolean,"validation_flags"?: NonNullable<Json>,"verified_correction"?: Json | null
                  }
                  Update: {
                    "clinic_id"?: string,"created_at"?: string,"document_id"?: string,"document_job_id"?: string | null,"estimated_cost_micro_usd"?: number | null,"id"?: string,"input_tokens"?: number | null,"model"?: string,"original_result"?: NonNullable<Json>,"output_tokens"?: number | null,"processing_ms"?: number | null,"prompt_version"?: string,"provider"?: string | null,"review_status"?: Database["public"]['Enums']["extraction_review_status"],"reviewed_at"?: string | null,"reviewed_by"?: string | null,"revision"?: number,"schema_version"?: string | null,"used_fallback"?: boolean,"validation_flags"?: NonNullable<Json>,"verified_correction"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_extractions_clinic_id_document_id_document_job_id_fkey"
      columns: ["clinic_id","document_id","document_job_id"]
isOneToOne: false
      referencedRelation: "document_jobs"
      referencedColumns: ["clinic_id","document_id","id"]
    },{
      foreignKeyName: "ai_extractions_clinic_id_document_id_fkey"
      columns: ["clinic_id","document_id"]
isOneToOne: true
      referencedRelation: "documents"
      referencedColumns: ["clinic_id","id"]
    },{
      foreignKeyName: "ai_extractions_clinic_id_reviewed_by_fkey"
      columns: ["clinic_id","reviewed_by"]
isOneToOne: false
      referencedRelation: "clinic_memberships"
      referencedColumns: ["clinic_id","user_id"]
    }
                  ]
                },"appointments": {
                  Row: {
                    "clinic_id": string,"created_at": string,"ends_at": string,"id": string,"notification_revision": number,"patient_id": string,"provider_id": string,"service_id": string,"starts_at": string,"status": Database["public"]['Enums']["appointment_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"created_at"?: string,"ends_at": string,"id"?: string,"notification_revision"?: number,"patient_id": string,"provider_id": string,"service_id": string,"starts_at": string,"status"?: Database["public"]['Enums']["appointment_status"]
                  }
                  Update: {
                    "clinic_id"?: string,"created_at"?: string,"ends_at"?: string,"id"?: string,"notification_revision"?: number,"patient_id"?: string,"provider_id"?: string,"service_id"?: string,"starts_at"?: string,"status"?: Database["public"]['Enums']["appointment_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointments_clinic_id_patient_id_fkey"
      columns: ["clinic_id","patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["clinic_id","id"]
    },{
      foreignKeyName: "appointments_clinic_id_provider_id_fkey"
      columns: ["clinic_id","provider_id"]
isOneToOne: false
      referencedRelation: "providers"
      referencedColumns: ["clinic_id","id"]
    },{
      foreignKeyName: "appointments_clinic_id_service_id_fkey"
      columns: ["clinic_id","service_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["clinic_id","id"]
    }
                  ]
                },"assistant_usage": {
                  Row: {
                    "actor_id": string,"clinic_id": string,"created_at": string,"id": string,"metrics": Json | null,"operation": string,"reserved_micro_usd": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id": string,"clinic_id": string,"created_at"?: string,"id"?: string,"metrics"?: Json | null,"operation": string,"reserved_micro_usd": number
                  }
                  Update: {
                    "actor_id"?: string,"clinic_id"?: string,"created_at"?: string,"id"?: string,"metrics"?: Json | null,"operation"?: string,"reserved_micro_usd"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "assistant_usage_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assistant_usage_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"clinic_id": string,"created_at": string,"entity_id": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"clinic_id": string,"created_at"?: string,"entity_id": string,"id"?: string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"clinic_id"?: string,"created_at"?: string,"entity_id"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_clinic_id_actor_id_fkey"
      columns: ["clinic_id","actor_id"]
isOneToOne: false
      referencedRelation: "clinic_memberships"
      referencedColumns: ["clinic_id","user_id"]
    },{
      foreignKeyName: "audit_logs_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    }
                  ]
                },"availability": {
                  Row: {
                    "clinic_id": string,"created_at": string,"ends_at": string,"id": string,"provider_id": string,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"created_at"?: string,"ends_at": string,"id"?: string,"provider_id": string,"starts_at": string
                  }
                  Update: {
                    "clinic_id"?: string,"created_at"?: string,"ends_at"?: string,"id"?: string,"provider_id"?: string,"starts_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "availability_clinic_id_provider_id_fkey"
      columns: ["clinic_id","provider_id"]
isOneToOne: false
      referencedRelation: "providers"
      referencedColumns: ["clinic_id","id"]
    }
                  ]
                },"clinic_invitations": {
                  Row: {
                    "accepted_at": string | null,"clinic_id": string,"created_at": string,"created_by": string,"email": string,"expires_at": string,"id": string,"role": Database["public"]['Enums']["clinic_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"clinic_id": string,"created_at"?: string,"created_by": string,"email": string,"expires_at"?: string,"id"?: string,"role": Database["public"]['Enums']["clinic_role"]
                  }
                  Update: {
                    "accepted_at"?: string | null,"clinic_id"?: string,"created_at"?: string,"created_by"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"role"?: Database["public"]['Enums']["clinic_role"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "clinic_invitations_clinic_id_created_by_fkey"
      columns: ["clinic_id","created_by"]
isOneToOne: false
      referencedRelation: "clinic_memberships"
      referencedColumns: ["clinic_id","user_id"]
    },{
      foreignKeyName: "clinic_invitations_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    }
                  ]
                },"clinic_memberships": {
                  Row: {
                    "clinic_id": string,"created_at": string,"role": Database["public"]['Enums']["clinic_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"created_at"?: string,"role": Database["public"]['Enums']["clinic_role"],"user_id": string
                  }
                  Update: {
                    "clinic_id"?: string,"created_at"?: string,"role"?: Database["public"]['Enums']["clinic_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "clinic_memberships_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clinic_memberships_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"clinics": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"timezone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"timezone": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"timezone"?: string
                  }
                  Relationships: [
                    
                  ]
                },"document_jobs": {
                  Row: {
                    "attempts": number,"clinic_id": string,"created_at": string,"document_id": string,"failure_code": string | null,"finished_at": string | null,"first_claimed_at": string | null,"id": string,"idempotency_key": string,"lease_expires_at": string | null,"max_attempts": number,"next_attempt_at": string,"retried_at": string | null,"status": Database["public"]['Enums']["document_job_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"clinic_id": string,"created_at"?: string,"document_id": string,"failure_code"?: string | null,"finished_at"?: string | null,"first_claimed_at"?: string | null,"id"?: string,"idempotency_key": string,"lease_expires_at"?: string | null,"max_attempts"?: number,"next_attempt_at"?: string,"retried_at"?: string | null,"status"?: Database["public"]['Enums']["document_job_status"]
                  }
                  Update: {
                    "attempts"?: number,"clinic_id"?: string,"created_at"?: string,"document_id"?: string,"failure_code"?: string | null,"finished_at"?: string | null,"first_claimed_at"?: string | null,"id"?: string,"idempotency_key"?: string,"lease_expires_at"?: string | null,"max_attempts"?: number,"next_attempt_at"?: string,"retried_at"?: string | null,"status"?: Database["public"]['Enums']["document_job_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_jobs_clinic_id_document_id_fkey"
      columns: ["clinic_id","document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["clinic_id","id"]
    }
                  ]
                },"documents": {
                  Row: {
                    "clinic_id": string,"content_sha256": string | null,"content_type": string,"created_at": string,"id": string,"original_filename": string | null,"patient_id": string,"processing_status": Database["public"]['Enums']["document_processing_status"],"size_bytes": number | null,"storage_path": string,"storage_state": string,"updated_at": string,"upload_key": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"content_sha256"?: string | null,"content_type": string,"created_at"?: string,"id"?: string,"original_filename"?: string | null,"patient_id": string,"processing_status"?: Database["public"]['Enums']["document_processing_status"],"size_bytes"?: number | null,"storage_path": string,"storage_state"?: string,"updated_at"?: string,"upload_key"?: string | null
                  }
                  Update: {
                    "clinic_id"?: string,"content_sha256"?: string | null,"content_type"?: string,"created_at"?: string,"id"?: string,"original_filename"?: string | null,"patient_id"?: string,"processing_status"?: Database["public"]['Enums']["document_processing_status"],"size_bytes"?: number | null,"storage_path"?: string,"storage_state"?: string,"updated_at"?: string,"upload_key"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "documents_clinic_id_patient_id_fkey"
      columns: ["clinic_id","patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["clinic_id","id"]
    }
                  ]
                },"extraction_reviews": {
                  Row: {
                    "clinic_id": string,"created_at": string,"decision": string,"extraction_id": string,"notes": string,"reviewer_id": string,"revision": number
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"created_at"?: string,"decision": string,"extraction_id": string,"notes": string,"reviewer_id": string,"revision": number
                  }
                  Update: {
                    "clinic_id"?: string,"created_at"?: string,"decision"?: string,"extraction_id"?: string,"notes"?: string,"reviewer_id"?: string,"revision"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "extraction_reviews_clinic_id_extraction_id_fkey"
      columns: ["clinic_id","extraction_id"]
isOneToOne: false
      referencedRelation: "ai_extractions"
      referencedColumns: ["clinic_id","id"]
    },{
      foreignKeyName: "extraction_reviews_clinic_id_reviewer_id_fkey"
      columns: ["clinic_id","reviewer_id"]
isOneToOne: false
      referencedRelation: "clinic_memberships"
      referencedColumns: ["clinic_id","user_id"]
    }
                  ]
                },"extraction_usage": {
                  Row: {
                    "claim_attempt": number,"clinic_id": string,"created_at": string,"duration_ms": number | null,"estimated_cost_micro_usd": number | null,"id": string,"input_tokens": number | null,"job_id": string,"model": string,"outcome": string,"output_tokens": number | null,"provider": string,"reserved_micro_usd": number,"used_fallback": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "claim_attempt": number,"clinic_id": string,"created_at"?: string,"duration_ms"?: number | null,"estimated_cost_micro_usd"?: number | null,"id"?: string,"input_tokens"?: number | null,"job_id": string,"model": string,"outcome"?: string,"output_tokens"?: number | null,"provider": string,"reserved_micro_usd": number,"used_fallback": boolean
                  }
                  Update: {
                    "claim_attempt"?: number,"clinic_id"?: string,"created_at"?: string,"duration_ms"?: number | null,"estimated_cost_micro_usd"?: number | null,"id"?: string,"input_tokens"?: number | null,"job_id"?: string,"model"?: string,"outcome"?: string,"output_tokens"?: number | null,"provider"?: string,"reserved_micro_usd"?: number,"used_fallback"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "extraction_usage_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    }
                  ]
                },"intake_forms": {
                  Row: {
                    "appointment_id": string,"clinic_id": string,"correction_request": string | null,"created_at": string,"form_data": NonNullable<Json>,"id": string,"patient_id": string,"reviewed_at": string | null,"revision": number,"status": Database["public"]['Enums']["intake_status"],"submitted_at": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id": string,"clinic_id": string,"correction_request"?: string | null,"created_at"?: string,"form_data"?: NonNullable<Json>,"id"?: string,"patient_id": string,"reviewed_at"?: string | null,"revision"?: number,"status"?: Database["public"]['Enums']["intake_status"],"submitted_at"?: string | null,"version"?: number
                  }
                  Update: {
                    "appointment_id"?: string,"clinic_id"?: string,"correction_request"?: string | null,"created_at"?: string,"form_data"?: NonNullable<Json>,"id"?: string,"patient_id"?: string,"reviewed_at"?: string | null,"revision"?: number,"status"?: Database["public"]['Enums']["intake_status"],"submitted_at"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "intake_forms_clinic_id_appointment_id_patient_id_fkey"
      columns: ["clinic_id","appointment_id","patient_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["clinic_id","id","patient_id"]
    }
                  ]
                },"intake_review_notes": {
                  Row: {
                    "clinic_id": string,"intake_form_id": string,"note": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"intake_form_id": string,"note": string
                  }
                  Update: {
                    "clinic_id"?: string,"intake_form_id"?: string,"note"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "intake_review_notes_clinic_id_intake_form_id_fkey"
      columns: ["clinic_id","intake_form_id"]
isOneToOne: false
      referencedRelation: "intake_forms"
      referencedColumns: ["clinic_id","id"]
    },{
      foreignKeyName: "intake_review_notes_clinic_id_intake_form_id_fkey"
      columns: ["clinic_id","intake_form_id"]
isOneToOne: false
      referencedRelation: "latest_intake_forms"
      referencedColumns: ["clinic_id","id"]
    }
                  ]
                },"knowledge_chunks": {
                  Row: {
                    "chunk_index": number,"clinic_id": string,"content_hash": string | null,"created_at": string,"document_id": string,"document_version": number,"embedding": string | null,"embedding_model": string | null,"id": string,"search_terms": unknown,"section_metadata": NonNullable<Json>,"text": string,"token_count": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "chunk_index": number,"clinic_id": string,"content_hash"?: string | null,"created_at"?: string,"document_id": string,"document_version"?: number,"embedding"?: string | null,"embedding_model"?: string | null,"id"?: string,"search_terms"?: never,"section_metadata"?: NonNullable<Json>,"text": string,"token_count"?: number | null
                  }
                  Update: {
                    "chunk_index"?: number,"clinic_id"?: string,"content_hash"?: string | null,"created_at"?: string,"document_id"?: string,"document_version"?: number,"embedding"?: string | null,"embedding_model"?: string | null,"id"?: string,"search_terms"?: never,"section_metadata"?: NonNullable<Json>,"text"?: string,"token_count"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "knowledge_chunks_clinic_id_document_id_fkey"
      columns: ["clinic_id","document_id"]
isOneToOne: false
      referencedRelation: "knowledge_documents"
      referencedColumns: ["clinic_id","id"]
    }
                  ]
                },"knowledge_documents": {
                  Row: {
                    "archived": boolean,"category": string,"chunk_count": number,"clinic_id": string,"content": string,"created_at": string,"id": string,"indexed_model": string | null,"ingestion_expires_at": string | null,"ingestion_lease": string | null,"ingestion_status": string,"published": boolean,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"category"?: string,"chunk_count"?: number,"clinic_id": string,"content": string,"created_at"?: string,"id"?: string,"indexed_model"?: string | null,"ingestion_expires_at"?: string | null,"ingestion_lease"?: string | null,"ingestion_status"?: string,"published"?: boolean,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "archived"?: boolean,"category"?: string,"chunk_count"?: number,"clinic_id"?: string,"content"?: string,"created_at"?: string,"id"?: string,"indexed_model"?: string | null,"ingestion_expires_at"?: string | null,"ingestion_lease"?: string | null,"ingestion_status"?: string,"published"?: boolean,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "knowledge_documents_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_jobs": {
                  Row: {
                    "accepted_at": string | null,"appointment_id": string,"appointment_revision": number,"appointment_starts_at": string | null,"attempts": number,"clinic_id": string,"created_at": string,"delivered_at": string | null,"event_type": Database["public"]['Enums']["notification_event_type"],"id": string,"idempotency_key": string,"last_error": string | null,"lease_expires_at": string | null,"lease_id": string | null,"max_attempts": number,"next_attempt_at": string | null,"processed_at": string | null,"provider_message_id": string | null,"scheduled_at": string,"send_started_at": string | null,"status": Database["public"]['Enums']["notification_job_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"appointment_id": string,"appointment_revision"?: number,"appointment_starts_at"?: string | null,"attempts"?: number,"clinic_id": string,"created_at"?: string,"delivered_at"?: string | null,"event_type": Database["public"]['Enums']["notification_event_type"],"id"?: string,"idempotency_key": string,"last_error"?: string | null,"lease_expires_at"?: string | null,"lease_id"?: string | null,"max_attempts"?: number,"next_attempt_at"?: string | null,"processed_at"?: string | null,"provider_message_id"?: string | null,"scheduled_at": string,"send_started_at"?: string | null,"status"?: Database["public"]['Enums']["notification_job_status"]
                  }
                  Update: {
                    "accepted_at"?: string | null,"appointment_id"?: string,"appointment_revision"?: number,"appointment_starts_at"?: string | null,"attempts"?: number,"clinic_id"?: string,"created_at"?: string,"delivered_at"?: string | null,"event_type"?: Database["public"]['Enums']["notification_event_type"],"id"?: string,"idempotency_key"?: string,"last_error"?: string | null,"lease_expires_at"?: string | null,"lease_id"?: string | null,"max_attempts"?: number,"next_attempt_at"?: string | null,"processed_at"?: string | null,"provider_message_id"?: string | null,"scheduled_at"?: string,"send_started_at"?: string | null,"status"?: Database["public"]['Enums']["notification_job_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_jobs_clinic_id_appointment_id_fkey"
      columns: ["clinic_id","appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["clinic_id","id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "appointment_id": string | null,"clinic_id": string,"created_at": string,"event_type": Database["public"]['Enums']["notification_event_type"] | null,"id": string,"idempotency_key": string | null,"message": string,"read_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"clinic_id": string,"created_at"?: string,"event_type"?: Database["public"]['Enums']["notification_event_type"] | null,"id"?: string,"idempotency_key"?: string | null,"message": string,"read_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "appointment_id"?: string | null,"clinic_id"?: string,"created_at"?: string,"event_type"?: Database["public"]['Enums']["notification_event_type"] | null,"id"?: string,"idempotency_key"?: string | null,"message"?: string,"read_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_clinic_id_appointment_id_fkey"
      columns: ["clinic_id","appointment_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["clinic_id","id"]
    },{
      foreignKeyName: "notifications_clinic_id_user_id_fkey"
      columns: ["clinic_id","user_id"]
isOneToOne: false
      referencedRelation: "clinic_memberships"
      referencedColumns: ["clinic_id","user_id"]
    }
                  ]
                },"patients": {
                  Row: {
                    "clinic_id": string,"created_at": string,"id": string,"name": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"created_at"?: string,"id"?: string,"name": string,"user_id"?: string | null
                  }
                  Update: {
                    "clinic_id"?: string,"created_at"?: string,"id"?: string,"name"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "patients_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "patients_clinic_id_user_id_fkey"
      columns: ["clinic_id","user_id"]
isOneToOne: true
      referencedRelation: "clinic_memberships"
      referencedColumns: ["clinic_id","user_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string | null,"id": string,"name": string,"phone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"id": string,"name": string,"phone"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"id"?: string,"name"?: string,"phone"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"providers": {
                  Row: {
                    "clinic_id": string,"created_at": string,"id": string,"specialization": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clinic_id": string,"created_at"?: string,"id"?: string,"specialization": string,"user_id": string
                  }
                  Update: {
                    "clinic_id"?: string,"created_at"?: string,"id"?: string,"specialization"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "providers_clinic_id_user_id_fkey"
      columns: ["clinic_id","user_id"]
isOneToOne: true
      referencedRelation: "clinic_memberships"
      referencedColumns: ["clinic_id","user_id"]
    }
                  ]
                },"services": {
                  Row: {
                    "active": boolean,"clinic_id": string,"created_at": string,"duration_minutes": number,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"clinic_id": string,"created_at"?: string,"duration_minutes": number,"id"?: string,"name": string
                  }
                  Update: {
                    "active"?: boolean,"clinic_id"?: string,"created_at"?: string,"duration_minutes"?: number,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "services_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "appointment_id": string | null,"assigned_to": string | null,"category": Database["public"]['Enums']["task_category"],"clinic_id": string,"completed_at": string | null,"created_at": string,"document_id": string | null,"due_at": string | null,"extraction_id": string | null,"id": string,"intake_form_id": string | null,"notes": string | null,"patient_id": string | null,"priority": Database["public"]['Enums']["task_priority"],"revision": number,"source_key": string | null,"status": Database["public"]['Enums']["task_status"],"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"assigned_to"?: string | null,"category"?: Database["public"]['Enums']["task_category"],"clinic_id": string,"completed_at"?: string | null,"created_at"?: string,"document_id"?: string | null,"due_at"?: string | null,"extraction_id"?: string | null,"id"?: string,"intake_form_id"?: string | null,"notes"?: string | null,"patient_id"?: string | null,"priority"?: Database["public"]['Enums']["task_priority"],"revision"?: number,"source_key"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title": string
                  }
                  Update: {
                    "appointment_id"?: string | null,"assigned_to"?: string | null,"category"?: Database["public"]['Enums']["task_category"],"clinic_id"?: string,"completed_at"?: string | null,"created_at"?: string,"document_id"?: string | null,"due_at"?: string | null,"extraction_id"?: string | null,"id"?: string,"intake_form_id"?: string | null,"notes"?: string | null,"patient_id"?: string | null,"priority"?: Database["public"]['Enums']["task_priority"],"revision"?: number,"source_key"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_clinic_id_appointment_id_patient_id_fkey"
      columns: ["clinic_id","appointment_id","patient_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["clinic_id","id","patient_id"]
    },{
      foreignKeyName: "tasks_clinic_id_assigned_to_fkey"
      columns: ["clinic_id","assigned_to"]
isOneToOne: false
      referencedRelation: "clinic_memberships"
      referencedColumns: ["clinic_id","user_id"]
    },{
      foreignKeyName: "tasks_clinic_id_document_id_fkey"
      columns: ["clinic_id","document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["clinic_id","id"]
    },{
      foreignKeyName: "tasks_clinic_id_extraction_id_fkey"
      columns: ["clinic_id","extraction_id"]
isOneToOne: false
      referencedRelation: "ai_extractions"
      referencedColumns: ["clinic_id","id"]
    },{
      foreignKeyName: "tasks_clinic_id_fkey"
      columns: ["clinic_id"]
isOneToOne: false
      referencedRelation: "clinics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_clinic_id_intake_form_id_fkey"
      columns: ["clinic_id","intake_form_id"]
isOneToOne: false
      referencedRelation: "intake_forms"
      referencedColumns: ["clinic_id","id"]
    },{
      foreignKeyName: "tasks_clinic_id_intake_form_id_fkey"
      columns: ["clinic_id","intake_form_id"]
isOneToOne: false
      referencedRelation: "latest_intake_forms"
      referencedColumns: ["clinic_id","id"]
    },{
      foreignKeyName: "tasks_clinic_id_patient_id_fkey"
      columns: ["clinic_id","patient_id"]
isOneToOne: false
      referencedRelation: "patients"
      referencedColumns: ["clinic_id","id"]
    }
                  ]
                }
          }
          Views: {
            "latest_intake_forms": {
                  Row: {
                    "appointment_id": string,"clinic_id": string,"form_data": NonNullable<Json>,"id": string,"patient_id": string,"patient_name": string,"service_name": string | null,"starts_at": string,"status": Database["public"]['Enums']["intake_status"],"submitted_at": string | null,"version": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "intake_forms_clinic_id_appointment_id_patient_id_fkey"
      columns: ["clinic_id","appointment_id","patient_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["clinic_id","id","patient_id"]
    }
                  ]
                }
          }
          Functions: {
            "accept_clinic_invitation":
{ Args: { "invitation_id": string }; Returns: string
                           },
"authorize_document_download":
{ Args: { "target_clinic": string,"target_document": string }; Returns: string
                           },
"available_appointment_slots":
{ Args: { "local_day": string,"replacing_appointment"?: string,"target_clinic": string,"target_provider": string,"target_service": string }; Returns: {
              "ends_at": string,"starts_at": string
            }[]
                           },
"begin_notification_send":
{ Args: { "claim_id": string,"target_job": string }; Returns: Json
                           },
"book_appointment":
{ Args: { "requested_start": string,"staff_patient"?: string,"target_clinic": string,"target_provider": string,"target_service": string }; Returns: string
                           },
"change_appointment":
{ Args: { "appointment_action": string,"requested_start"?: string,"requested_status"?: Database["public"]['Enums']["appointment_status"],"target_appointment": string,"target_clinic": string }; Returns: string
                           },
"claim_document_job":
{ Args: { "lease_seconds"?: number,"target_document"?: string }; Returns: {
              "attempt": number,"document_id": string,"job_id": string,"lease_until": string,"object_path": string
            }[]
                           },
"claim_knowledge_ingestion":
{ Args: { "actor": string,"clinic": string,"document": string,"expected_version": number,"model": string }; Returns: Json
                           },
"claim_notification_jobs":
{ Args: { "batch_size"?: number }; Returns: {
              "claim_id": string,"event_type": Database["public"]['Enums']["notification_event_type"],"job_id": string
            }[]
                           },
"consume_api_rate_limit":
{ Args: { "request_scope": string }; Returns: number
                           },
"document_cleanup_batch":
{ Args: { "target_document"?: string }; Returns: {
              "document_id": string,"object_path": string
            }[]
                           },
"finalize_document_upload":
{ Args: { "actor": string,"target_document": string }; Returns: string
                           },
"finish_document_job":
{ Args: { "base_retry_seconds"?: number,"claim_attempt": number,"outcome": string,"target_job": string }; Returns: boolean
                           },
"get_document_job":
{ Args: { "target_clinic": string,"target_document": string }; Returns: {
              "attempts": number,"can_delete": boolean,"can_retry": boolean,"failure_code": string,"next_attempt_at": string,"status": Database["public"]['Enums']["document_job_status"]
            }[]
                           },
"get_staff_analytics":
{ Args: { "date_preset"?: string,"end_day"?: string,"section": string,"start_day"?: string,"target_clinic": string,"target_provider"?: string,"target_service"?: string,"visit_status"?: Database["public"]['Enums']["appointment_status"] }; Returns: Json
                           },
"issue_clinic_invitation":
{ Args: { "invited_role": Database["public"]['Enums']["clinic_role"],"recipient_email": string,"target_clinic": string }; Returns: string
                           },
"list_staff_notification_failures":
{ Args: { "page_number"?: number,"target_clinic": string,"target_job"?: string }; Returns: {
              "appointment_id": string,"attempts": number,"event_type": Database["public"]['Enums']["notification_event_type"],"id": string,"last_error": string,"processed_at": string,"scheduled_at": string,"status": Database["public"]['Enums']["notification_job_status"]
            }[]
                           },
"list_task_assignees":
{ Args: { "target_clinic": string }; Returns: {
              "id": string,"name": string
            }[]
                           },
"manage_administrative_task":
{ Args: { "assignee"?: string,"deadline"?: string,"expected_revision"?: number,"target_clinic": string,"target_patient"?: string,"target_task"?: string,"task_notes"?: string,"task_priority": Database["public"]['Enums']["task_priority"],"task_status": Database["public"]['Enums']["task_status"],"task_title": string }; Returns: {
              "appointment_id": string | null,
"assigned_to": string | null,
"category": Database["public"]['Enums']["task_category"],
"clinic_id": string,
"completed_at": string | null,
"created_at": string,
"document_id": string | null,
"due_at": string | null,
"extraction_id": string | null,
"id": string,
"intake_form_id": string | null,
"notes": string | null,
"patient_id": string | null,
"priority": Database["public"]['Enums']["task_priority"],
"revision": number,
"source_key": string | null,
"status": Database["public"]['Enums']["task_status"],
"title": string
            }
                          SetofOptions: {
        from: "*"
        to: "tasks"
        isOneToOne: true
        isSetofReturn: false
      } },
"manage_knowledge_document":
{ Args: { "action": string,"clinic": string,"document": string,"expected_version": number,"new_category": string,"new_content": string,"new_title": string }; Returns: string
                           },
"manage_provider_availability":
{ Args: { "target_clinic": string,"target_provider": string,"target_window"?: string,"window_action": string,"window_end"?: string,"window_start"?: string }; Returns: string
                           },
"mark_patient_notifications_read":
{ Args: { "target_clinic": string,"target_notification"?: string }; Returns: number
                           },
"purge_deleted_document":
{ Args: { "target_document": string }; Returns: undefined
                           },
"registration_clinics":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"name": string
            }[]
                           },
"request_clinic_assistance":
{ Args: { "target_clinic": string }; Returns: undefined
                           },
"request_document_deletion":
{ Args: { "target_clinic": string,"target_document": string }; Returns: string
                           },
"reserve_assistant_usage":
{ Args: { "actor": string,"clinic": string,"daily_budget": number,"kind": string,"per_minute": number,"reservation": number }; Returns: string
                           },
"reserve_document_upload":
{ Args: { "actor": string,"file_bytes": number,"file_sha256": string,"filename": string,"mime_type": string,"request_key": string,"target_clinic": string }; Returns: {
              "already_uploaded": boolean,"document_id": string,"object_path": string
            }[]
                           },
"reserve_extraction_usage":
{ Args: { "claim_attempt": number,"clinic_calls": number,"daily_budget": number,"fallback": boolean,"job_budget": number,"job_calls": number,"model_name": string,"provider_name": string,"reservation": number,"target_job": string }; Returns: string
                           },
"retry_document_job":
{ Args: { "target_clinic": string,"target_document": string }; Returns: string
                           },
"review_document_extraction":
{ Args: { "action": string,"correction": Json,"expected_revision": number,"review_notes": string,"reviewer": string,"target_clinic": string,"target_document": string }; Returns: string
                           },
"review_patient_intake":
{ Args: { "expected_revision": number,"patient_correction"?: string,"private_note"?: string,"review_action": string,"target_clinic": string,"target_intake": string }; Returns: string
                           },
"save_scheduling_service":
{ Args: { "service_active": boolean,"service_minutes": number,"service_name": string,"target_clinic": string,"target_service"?: string }; Returns: string
                           },
"scheduling_providers":
{ Args: { "target_clinic": string }; Returns: {
              "bookable": boolean,"id": string,"name": string,"specialization": string
            }[]
                           },
"search_knowledge":
{ Args: { "candidate_limit": number,"clinic": string,"model": string,"query_embedding": string }; Returns: {
              "chunk_id": string,"content": string,"document_id": string,"document_version": number,"heading": string,"score": number,"title": string
            }[]
                           },
"search_knowledge_keywords":
{ Args: { "candidate_limit": number,"clinic": string,"model": string,"question": string }; Returns: {
              "chunk_id": string,"content": string,"document_id": string,"document_version": number,"heading": string,"score": number,"title": string
            }[]
                           },
"settle_document_extraction":
{ Args: { "claim_attempt": number,"extraction"?: Json,"failure"?: string,"outcome": string,"target_job": string }; Returns: boolean
                           },
"settle_knowledge_ingestion":
{ Args: { "chunks": Json,"clinic": string,"document": string,"lease": string,"model": string }; Returns: boolean
                           },
"settle_notification_job":
{ Args: { "claim_id": string,"failure_code"?: string,"message_id"?: string,"send_outcome": string,"target_job": string }; Returns: Database["public"]['Enums']["notification_job_status"]
                           },
"write_patient_intake":
{ Args: { "expected_revision"?: number,"input_data"?: Json,"intake_action": string,"target_appointment": string,"target_clinic": string,"target_intake"?: string }; Returns: string
                           }
          }
          Enums: {
            "appointment_status": "scheduled"|"confirmed"|"checked_in"|"completed"|"cancelled"|"no_show","clinic_role": "patient"|"staff"|"admin","document_job_status": "pending"|"processing"|"succeeded"|"failed","document_processing_status": "pending"|"processing"|"review_required"|"approved"|"failed","extraction_review_status": "review_required"|"changes_requested"|"approved"|"rejected","intake_status": "draft"|"submitted"|"under_review"|"changes_requested"|"approved","notification_event_type": "booking_confirmation"|"appointment_reminder"|"appointment_rescheduled"|"appointment_cancelled"|"intake_reminder","notification_job_status": "pending"|"processing"|"accepted"|"delivered"|"failed"|"uncertain"|"cancelled","task_category": "general"|"intake_incomplete"|"intake_review"|"intake_correction"|"extraction_review"|"extraction_failure"|"assistance"|"notification_failure","task_priority": "low"|"normal"|"high"|"urgent","task_status": "open"|"in_progress"|"completed"|"cancelled"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "appointment_status": ["scheduled", "confirmed", "checked_in", "completed", "cancelled", "no_show"],"clinic_role": ["patient", "staff", "admin"],"document_job_status": ["pending", "processing", "succeeded", "failed"],"document_processing_status": ["pending", "processing", "review_required", "approved", "failed"],"extraction_review_status": ["review_required", "changes_requested", "approved", "rejected"],"intake_status": ["draft", "submitted", "under_review", "changes_requested", "approved"],"notification_event_type": ["booking_confirmation", "appointment_reminder", "appointment_rescheduled", "appointment_cancelled", "intake_reminder"],"notification_job_status": ["pending", "processing", "accepted", "delivered", "failed", "uncertain", "cancelled"],"task_category": ["general", "intake_incomplete", "intake_review", "intake_correction", "extraction_review", "extraction_failure", "assistance", "notification_failure"],"task_priority": ["low", "normal", "high", "urgent"],"task_status": ["open", "in_progress", "completed", "cancelled"]
          }
        }
} as const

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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      applications: {
        Row: {
          applied_at: string
          ats_job_description: string | null
          ats_keywords_json: Json
          ats_score: number | null
          company: string
          created_at: string
          id: string
          job_id: number | null
          job_title: string
          job_url: string
          notes: string | null
          request_id: string | null
          resume_label: string | null
          resume_version_id: string | null
          source: string
          status: string
          status_history: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          applied_at?: string
          ats_job_description?: string | null
          ats_keywords_json?: Json
          ats_score?: number | null
          company: string
          created_at?: string
          id?: string
          job_id?: number | null
          job_title: string
          job_url?: string
          notes?: string | null
          request_id?: string | null
          resume_label?: string | null
          resume_version_id?: string | null
          source?: string
          status?: string
          status_history?: Json
          updated_at?: string
          user_id: string
        }
        Update: {
          applied_at?: string
          ats_job_description?: string | null
          ats_keywords_json?: Json
          ats_score?: number | null
          company?: string
          created_at?: string
          id?: string
          job_id?: number | null
          job_title?: string
          job_url?: string
          notes?: string | null
          request_id?: string | null
          resume_label?: string | null
          resume_version_id?: string | null
          source?: string
          status?: string
          status_history?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_resume_version_id_fkey"
            columns: ["resume_version_id"]
            isOneToOne: false
            referencedRelation: "resume_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      autofill_events: {
        Row: {
          created_at: string
          field_details: Json | null
          fields_detected: number
          fields_filled: number
          id: string
          page_host: string
          provider: string
          resume_attached: boolean
          user_id: string
          user_note: string | null
        }
        Insert: {
          created_at?: string
          field_details?: Json | null
          fields_detected?: number
          fields_filled?: number
          id?: string
          page_host?: string
          provider?: string
          resume_attached?: boolean
          user_id: string
          user_note?: string | null
        }
        Update: {
          created_at?: string
          field_details?: Json | null
          fields_detected?: number
          fields_filled?: number
          id?: string
          page_host?: string
          provider?: string
          resume_attached?: boolean
          user_id?: string
          user_note?: string | null
        }
        Relationships: []
      }
      alert_delivery_events: {
        Row: {
          channel: string
          created_at: string
          delivered_at: string
          id: number
          job_external_key: string
          job_id: number | null
          saved_search_id: number
          status: string
          user_id: string
        }
        Insert: {
          channel?: string
          created_at?: string
          delivered_at?: string
          id?: number
          job_external_key: string
          job_id?: number | null
          saved_search_id: number
          status?: string
          user_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          delivered_at?: string
          id?: number
          job_external_key?: string
          job_id?: number | null
          saved_search_id?: number
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "alert_delivery_events_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alert_delivery_events_saved_search_id_fkey"
            columns: ["saved_search_id"]
            isOneToOne: false
            referencedRelation: "saved_searches"
            referencedColumns: ["id"]
          },
        ]
      }
      email_templates: {
        Row: {
          body: string
          created_at: string
          id: string
          name: string
          subject: string
          updated_at: string
          user_id: string
        }
        Insert: {
          body?: string
          created_at?: string
          id?: string
          name: string
          subject?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          name?: string
          subject?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "jobs_source_feed_key_fkey"
            columns: ["source_feed_key"]
            isOneToOne: false
            referencedRelation: "source_feed_registry"
            referencedColumns: ["feed_key"]
          },
        ]
      }
      email_config: {
        Row: {
          created_at: string
          gmail_app_password: string
          gmail_email: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          gmail_app_password: string
          gmail_email: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          gmail_app_password?: string
          gmail_email?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      email_logs: {
        Row: {
          body: string
          created_at: string
          error_message: string | null
          id: string
          open_count: number
          opened_at: string | null
          recruiter_id: string
          sent_at: string
          status: string
          subject: string
          template_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          error_message?: string | null
          id?: string
          open_count?: number
          opened_at?: string | null
          recruiter_id: string
          sent_at?: string
          status?: string
          subject: string
          template_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          error_message?: string | null
          id?: string
          open_count?: number
          opened_at?: string | null
          recruiter_id?: string
          sent_at?: string
          status?: string
          subject?: string
          template_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_logs_recruiter_id_fkey"
            columns: ["recruiter_id"]
            isOneToOne: false
            referencedRelation: "recruiters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_logs_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "email_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      ingestion_state: {
        Row: {
          key: string
          updated_at: string | null
          value: string
        }
        Insert: {
          key: string
          updated_at?: string | null
          value: string
        }
        Update: {
          key?: string
          updated_at?: string | null
          value?: string
        }
        Relationships: []
      }
      in_app_alerts: {
        Row: {
          alert_frequency: string
          body: string
          created_at: string
          id: number
          job_external_key: string
          job_id: number | null
          read_at: string | null
          saved_search_id: number
          title: string
          user_id: string
        }
        Insert: {
          alert_frequency?: string
          body: string
          created_at?: string
          id?: number
          job_external_key: string
          job_id?: number | null
          read_at?: string | null
          saved_search_id: number
          title: string
          user_id: string
        }
        Update: {
          alert_frequency?: string
          body?: string
          created_at?: string
          id?: number
          job_external_key?: string
          job_id?: number | null
          read_at?: string | null
          saved_search_id?: number
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "in_app_alerts_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "in_app_alerts_saved_search_id_fkey"
            columns: ["saved_search_id"]
            isOneToOne: false
            referencedRelation: "saved_searches"
            referencedColumns: ["id"]
          },
        ]
      }
      job_events: {
        Row: {
          event_time: string
          event_type: string
          id: number
          job_id: number
          payload_hash: string | null
        }
        Insert: {
          event_time?: string
          event_type: string
          id?: number
          job_id: number
          payload_hash?: string | null
        }
        Update: {
          event_time?: string
          event_type?: string
          id?: number
          job_id?: number
          payload_hash?: string | null
        }
        Relationships: []
      }
      job_feedback_events: {
        Row: {
          created_at: string
          employer_name: string | null
          id: number
          job_external_key: string
          job_id: number | null
          job_title: string | null
          role_family: string | null
          signal_type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          employer_name?: string | null
          id?: number
          job_external_key: string
          job_id?: number | null
          job_title?: string | null
          role_family?: string | null
          signal_type: string
          user_id: string
        }
        Update: {
          created_at?: string
          employer_name?: string | null
          id?: number
          job_external_key?: string
          job_id?: number | null
          job_title?: string | null
          role_family?: string | null
          signal_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_feedback_events_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      job_tags: {
        Row: {
          job_id: number
          tag: string
        }
        Insert: {
          job_id: number
          tag: string
        }
        Update: {
          job_id?: number
          tag?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_tags_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      jobs: {
        Row: {
          application_deadline: string | null
          career_stage: string
          career_stage_confidence: number
          citizenship_required: boolean
          company_canonical: string | null
          company_tier: string
          consultancy_flag: boolean
          description: string | null
          description_en: string | null
          employer_id: string | null
          employer_name: string | null
          employment_type: string | null
          headline: string
          headline_en: string | null
          id: number
          ingested_at: string | null
          is_active: boolean | null
          is_noise: boolean
          is_grad_program: boolean
          is_relevant: boolean | null
          is_target_role: boolean
          lang: string | null
          municipality: string | null
          municipality_code: string | null
          occupation_id: string | null
          occupation_label: string | null
          payload_hash: string | null
          published_at: string | null
          raw_json: Json | null
          reason_codes: string[]
          relevance_score: number
          region: string | null
          region_code: string | null
          remote_flag: boolean | null
          removed_at: string | null
          role_family: string
          role_family_confidence: number
          security_clearance_required: boolean
          is_direct_company_source: boolean
          source_name: string
          source_company_key: string | null
          source_kind: string | null
          source_provider: string | null
          source_feed_key: string | null
          source_url: string | null
          swedish_required: boolean
          ssyk_code: string | null
          updated_at: string | null
          working_hours: string | null
          years_required_min: number | null
        }
        Insert: {
          application_deadline?: string | null
          career_stage?: string
          career_stage_confidence?: number
          citizenship_required?: boolean
          company_canonical?: string | null
          company_tier?: string
          consultancy_flag?: boolean
          description?: string | null
          description_en?: string | null
          employer_id?: string | null
          employer_name?: string | null
          employment_type?: string | null
          headline: string
          headline_en?: string | null
          id: number
          ingested_at?: string | null
          is_active?: boolean | null
          is_noise?: boolean
          is_grad_program?: boolean
          is_relevant?: boolean | null
          is_target_role?: boolean
          lang?: string | null
          municipality?: string | null
          municipality_code?: string | null
          occupation_id?: string | null
          occupation_label?: string | null
          payload_hash?: string | null
          published_at?: string | null
          raw_json?: Json | null
          reason_codes?: string[]
          relevance_score?: number
          region?: string | null
          region_code?: string | null
          remote_flag?: boolean | null
          removed_at?: string | null
          role_family?: string
          role_family_confidence?: number
          security_clearance_required?: boolean
          is_direct_company_source?: boolean
          source_name?: string
          source_company_key?: string | null
          source_kind?: string | null
          source_provider?: string | null
          source_feed_key?: string | null
          source_url?: string | null
          swedish_required?: boolean
          ssyk_code?: string | null
          updated_at?: string | null
          working_hours?: string | null
          years_required_min?: number | null
        }
        Update: {
          application_deadline?: string | null
          career_stage?: string
          career_stage_confidence?: number
          citizenship_required?: boolean
          company_canonical?: string | null
          company_tier?: string
          consultancy_flag?: boolean
          description?: string | null
          description_en?: string | null
          employer_id?: string | null
          employer_name?: string | null
          employment_type?: string | null
          headline?: string
          headline_en?: string | null
          id?: number
          ingested_at?: string | null
          is_active?: boolean | null
          is_noise?: boolean
          is_grad_program?: boolean
          is_relevant?: boolean | null
          is_target_role?: boolean
          lang?: string | null
          municipality?: string | null
          municipality_code?: string | null
          occupation_id?: string | null
          occupation_label?: string | null
          payload_hash?: string | null
          published_at?: string | null
          raw_json?: Json | null
          reason_codes?: string[]
          relevance_score?: number
          region?: string | null
          region_code?: string | null
          remote_flag?: boolean | null
          removed_at?: string | null
          role_family?: string
          role_family_confidence?: number
          security_clearance_required?: boolean
          is_direct_company_source?: boolean
          source_name?: string
          source_company_key?: string | null
          source_kind?: string | null
          source_provider?: string | null
          source_feed_key?: string | null
          source_url?: string | null
          swedish_required?: boolean
          ssyk_code?: string | null
          updated_at?: string | null
          working_hours?: string | null
          years_required_min?: number | null
        }
        Relationships: []
      }
      outreach_touches: {
        Row: {
          application_id: string | null
          channel: string
          created_at: string
          follow_up_on: string | null
          id: string
          message: string
          recruiter_id: string
          replied_at: string | null
          sent_at: string
          user_id: string
        }
        Insert: {
          application_id?: string | null
          channel?: string
          created_at?: string
          follow_up_on?: string | null
          id?: string
          message?: string
          recruiter_id: string
          replied_at?: string | null
          sent_at?: string
          user_id: string
        }
        Update: {
          application_id?: string | null
          channel?: string
          created_at?: string
          follow_up_on?: string | null
          id?: string
          message?: string
          recruiter_id?: string
          replied_at?: string | null
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      outreach_settings: {
        Row: {
          apps_script_secret: string | null
          apps_script_url: string | null
          created_at: string
          daily_draft_cap: number
          default_template_id: string | null
          track_opens: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          apps_script_secret?: string | null
          apps_script_url?: string | null
          created_at?: string
          daily_draft_cap?: number
          default_template_id?: string | null
          track_opens?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          apps_script_secret?: string | null
          apps_script_url?: string | null
          created_at?: string
          daily_draft_cap?: number
          default_template_id?: string | null
          track_opens?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profile_facts: {
        Row: {
          created_at: string
          description: string | null
          end_date: string | null
          fact_type: string
          id: string
          is_current: boolean | null
          location: string | null
          organization: string | null
          sort_order: number
          start_date: string | null
          structured_data: Json
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          end_date?: string | null
          fact_type: string
          id?: string
          is_current?: boolean | null
          location?: string | null
          organization?: string | null
          sort_order?: number
          start_date?: string | null
          structured_data?: Json
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          end_date?: string | null
          fact_type?: string
          id?: string
          is_current?: boolean | null
          location?: string | null
          organization?: string | null
          sort_order?: number
          start_date?: string | null
          structured_data?: Json
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      recruiters: {
        Row: {
          company: string | null
          created_at: string
          email: string | null
          id: string
          linkedin_url: string | null
          name: string
          notes: string | null
          title: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          company?: string | null
          created_at?: string
          email?: string | null
          id?: string
          linkedin_url?: string | null
          name: string
          notes?: string | null
          title?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          company?: string | null
          created_at?: string
          email?: string | null
          id?: string
          linkedin_url?: string | null
          name?: string
          notes?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      relevance_labels: {
        Row: {
          created_at: string
          id: number
          job_id: number
          label: number
          lens: string
          rationale: string | null
          reviewer_key: string
        }
        Insert: {
          created_at?: string
          id?: number
          job_id: number
          label: number
          lens: string
          rationale?: string | null
          reviewer_key: string
        }
        Update: {
          created_at?: string
          id?: number
          job_id?: number
          label?: number
          lens?: string
          rationale?: string | null
          reviewer_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "relevance_labels_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      resume_versions: {
        Row: {
          created_at: string
          file_name: string | null
          file_size_bytes: number | null
          id: string
          is_default: boolean
          label: string
          mime_type: string | null
          notes: string | null
          parsed_text: string | null
          storage_path: string | null
          target_role: string | null
          text_extracted_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          file_name?: string | null
          file_size_bytes?: number | null
          id?: string
          is_default?: boolean
          label: string
          mime_type?: string | null
          notes?: string | null
          parsed_text?: string | null
          storage_path?: string | null
          target_role?: string | null
          text_extracted_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          file_name?: string | null
          file_size_bytes?: number | null
          id?: string
          is_default?: boolean
          label?: string
          mime_type?: string | null
          notes?: string | null
          parsed_text?: string | null
          storage_path?: string | null
          target_role?: string | null
          text_extracted_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      saved_searches: {
        Row: {
          alert_frequency: string
          alert_last_sent_at: string | null
          alerts_enabled: boolean
          created_at: string | null
          english_only: boolean | null
          id: number
          include_jobtech_in_high_signal: boolean
          keywords: string[] | null
          last_checked_at: string | null
          lens: string
          name: string
          regions: string[] | null
          remote_only: boolean | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          alert_frequency?: string
          alert_last_sent_at?: string | null
          alerts_enabled?: boolean
          created_at?: string | null
          english_only?: boolean | null
          id?: number
          include_jobtech_in_high_signal?: boolean
          keywords?: string[] | null
          last_checked_at?: string | null
          lens?: string
          name: string
          regions?: string[] | null
          remote_only?: boolean | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          alert_frequency?: string
          alert_last_sent_at?: string | null
          alerts_enabled?: boolean
          created_at?: string | null
          english_only?: boolean | null
          id?: number
          include_jobtech_in_high_signal?: boolean
          keywords?: string[] | null
          last_checked_at?: string | null
          lens?: string
          name?: string
          regions?: string[] | null
          remote_only?: boolean | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      source_feed_probe_runs: {
        Row: {
          error_text: string | null
          feed_key: string
          fetched_rows: number
          http_requests: number
          http_status: number | null
          id: number
          location_filtering_supported: boolean
          persisted_rows: number
          provider: string
          removed_rows: number
          run_at: string
          target_rows: number
        }
        Insert: {
          error_text?: string | null
          feed_key: string
          fetched_rows?: number
          http_requests?: number
          http_status?: number | null
          id?: number
          location_filtering_supported?: boolean
          persisted_rows?: number
          provider: string
          removed_rows?: number
          run_at?: string
          target_rows?: number
        }
        Update: {
          error_text?: string | null
          feed_key?: string
          fetched_rows?: number
          http_requests?: number
          http_status?: number | null
          id?: number
          location_filtering_supported?: boolean
          persisted_rows?: number
          provider?: string
          removed_rows?: number
          run_at?: string
          target_rows?: number
        }
        Relationships: [
          {
            foreignKeyName: "source_feed_probe_runs_feed_key_fkey"
            columns: ["feed_key"]
            isOneToOne: false
            referencedRelation: "source_feed_registry"
            referencedColumns: ["feed_key"]
          },
        ]
      }
      source_feed_registry: {
        Row: {
          company_canonical: string
          created_at: string
          enabled: boolean
          feed_key: string
          high_signal_eligible: boolean
          provider: string
          quality_band: string
          updated_at: string
        }
        Insert: {
          company_canonical: string
          created_at?: string
          enabled?: boolean
          feed_key: string
          high_signal_eligible?: boolean
          provider: string
          quality_band?: string
          updated_at?: string
        }
        Update: {
          company_canonical?: string
          created_at?: string
          enabled?: boolean
          feed_key?: string
          high_signal_eligible?: boolean
          provider?: string
          quality_band?: string
          updated_at?: string
        }
        Relationships: []
      }
      taxonomy_cache: {
        Row: {
          cached_at: string | null
          concept_id: string
          concept_type: string
          parent_id: string | null
          preferred_label: string
          ssyk_code: string | null
        }
        Insert: {
          cached_at?: string | null
          concept_id: string
          concept_type: string
          parent_id?: string | null
          preferred_label: string
          ssyk_code?: string | null
        }
        Update: {
          cached_at?: string | null
          concept_id?: string
          concept_type?: string
          parent_id?: string | null
          preferred_label?: string
          ssyk_code?: string | null
        }
        Relationships: []
      }
      tracked_jobs: {
        Row: {
          created_at: string | null
          id: number
          job_id: number
          notes: string | null
          status: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: number
          job_id: number
          notes?: string | null
          status?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: number
          job_id?: number
          notes?: string | null
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tracked_jobs_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      user_ranking_state: {
        Row: {
          demoted_companies: string[]
          demoted_role_families: string[]
          high_signal_score_delta: number
          preferred_companies: string[]
          preferred_role_families: string[]
          updated_at: string
          user_id: string
        }
        Insert: {
          demoted_companies?: string[]
          demoted_role_families?: string[]
          high_signal_score_delta?: number
          preferred_companies?: string[]
          preferred_role_families?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          demoted_companies?: string[]
          demoted_role_families?: string[]
          high_signal_score_delta?: number
          preferred_companies?: string[]
          preferred_role_families?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      startup_outreach: {
        Row: {
          company_name: string
          company_website: string
          created_at: string
          drafted_at: string | null
          email: string
          email_confidence: string
          follow_up_on: string | null
          founder_name: string
          founder_title: string
          gmail_draft_id: string | null
          gmail_message_id: string | null
          gmail_thread_id: string | null
          id: string
          linkedin_url: string | null
          open_events: string[]
          recruiter_id: string | null
          replied_at: string | null
          score: number
          sent_at: string | null
          startup_id: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          company_name?: string
          company_website?: string
          created_at?: string
          drafted_at?: string | null
          email?: string
          email_confidence?: string
          follow_up_on?: string | null
          founder_name?: string
          founder_title?: string
          gmail_draft_id?: string | null
          gmail_message_id?: string | null
          gmail_thread_id?: string | null
          id?: string
          linkedin_url?: string | null
          open_events?: string[]
          recruiter_id?: string | null
          replied_at?: string | null
          score?: number
          sent_at?: string | null
          startup_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          company_name?: string
          company_website?: string
          created_at?: string
          drafted_at?: string | null
          email?: string
          email_confidence?: string
          follow_up_on?: string | null
          founder_name?: string
          founder_title?: string
          gmail_draft_id?: string | null
          gmail_message_id?: string | null
          gmail_thread_id?: string | null
          id?: string
          linkedin_url?: string | null
          open_events?: string[]
          recruiter_id?: string | null
          replied_at?: string | null
          score?: number
          sent_at?: string | null
          startup_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      startups: {
        Row: {
          batch: string
          batch_date: string | null
          domain: string
          founders: Json | null
          founders_fetched_at: string | null
          id: string
          industry: string
          is_hiring: boolean
          jobs: Json | null
          locations: string
          logo_url: string | null
          name: string
          one_liner: string
          regions: string[]
          slug: string
          tags: string[]
          team_size: number | null
          updated_at: string
          website: string
        }
        Insert: {
          batch?: string
          batch_date?: string | null
          domain?: string
          founders?: Json | null
          founders_fetched_at?: string | null
          id: string
          industry?: string
          is_hiring?: boolean
          jobs?: Json | null
          locations?: string
          logo_url?: string | null
          name: string
          one_liner?: string
          regions?: string[]
          slug: string
          tags?: string[]
          team_size?: number | null
          updated_at?: string
          website?: string
        }
        Update: {
          batch?: string
          batch_date?: string | null
          domain?: string
          founders?: Json | null
          founders_fetched_at?: string | null
          id?: string
          industry?: string
          is_hiring?: boolean
          jobs?: Json | null
          locations?: string
          logo_url?: string | null
          name?: string
          one_liner?: string
          regions?: string[]
          slug?: string
          tags?: string[]
          team_size?: number | null
          updated_at?: string
          website?: string
        }
        Relationships: []
      }
      user_profile: {
        Row: {
          about_me: string
          autofill_extra: Json
          created_at: string
          email: string
          first_name: string
          github_url?: string | null
          full_name: string | null
          headline: string | null
          last_name: string
          linkedin_url: string | null
          location: string | null
          phone: string
          portfolio_url: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          about_me?: string
          autofill_extra?: Json
          created_at?: string
          email?: string
          first_name?: string
          github_url?: string | null
          full_name?: string | null
          headline?: string | null
          last_name?: string
          linkedin_url?: string | null
          location?: string | null
          phone?: string
          portfolio_url?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          about_me?: string
          autofill_extra?: Json
          created_at?: string
          email?: string
          first_name?: string
          github_url?: string | null
          full_name?: string | null
          headline?: string | null
          last_name?: string
          linkedin_url?: string | null
          location?: string | null
          phone?: string
          portfolio_url?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_skills: {
        Row: {
          created_at: string | null
          id: number
          proficiency: string
          skill: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: never
          proficiency?: string
          skill: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: never
          proficiency?: string
          skill?: string
          user_id?: string
        }
        Relationships: []
      }
      watched_companies: {
        Row: {
          created_at: string | null
          employer_id: string | null
          employer_name: string
          id: number
          user_id: string
        }
        Insert: {
          created_at?: string | null
          employer_id?: string | null
          employer_name: string
          id?: never
          user_id: string
        }
        Update: {
          created_at?: string | null
          employer_id?: string | null
          employer_name?: string
          id?: never
          user_id?: string
        }
        Relationships: []
      }
      weekly_digests: {
        Row: {
          digest_json: Json
          generated_at: string | null
          id: number
          period_end: string
          period_start: string
        }
        Insert: {
          digest_json: Json
          generated_at?: string | null
          id?: number
          period_end: string
          period_start: string
        }
        Update: {
          digest_json?: Json
          generated_at?: string | null
          id?: number
          period_end?: string
          period_start?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      record_startup_open: {
        Args: { row_id: string }
        Returns: undefined
      }
      generate_saved_search_alerts: {
        Args: {
          p_frequency: string
        }
        Returns: {
          inserted_alerts: number
          processed_searches: number
        }[]
      }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

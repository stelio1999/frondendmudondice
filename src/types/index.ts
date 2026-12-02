export interface Document {
  id: string;
  user_id: string;
  title: string;
  file_url: string;
  file_type: string;
  extracted_text: string | null;
  created_at: string;
  updated_at: string;
}

export interface AIResponse {
  response: string;
}

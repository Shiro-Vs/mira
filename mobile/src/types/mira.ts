export interface Profile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  expo_push_token: string | null;
}

export interface SpaceMember {
  space_id: string;
  user_id: string;
  role: 'owner' | 'member';
  muted: boolean;
  joined_at: string;
  profile?: Profile;
}

export interface Space {
  id: string;
  name: string;
  invite_code: string;
  max_members: number;
  color: string;
  icon: string;
  created_by: string;
  created_at: string;
  members: SpaceMember[];
}

export type ChallengeDurationType = 'weekly' | 'monthly' | 'indefinite';

export interface SpaceChallenge {
  id: string;
  space_id: string;
  week_start: string;
  duration_type: ChallengeDurationType;
  ends_at: string | null;
  createdByName?: string | null;
  challenge: {
    id?: string;
    title: string;
    description: string;
    emoji: string;
  };
  completedByUserIds: string[];
}

export interface Moment {
  id: string;
  space_id: string;
  author_id: string;
  space_challenge_id: string | null;
  image_url: string;
  audio_url: string | null;
  note: string | null;
  ai_status: 'pending' | 'processing' | 'done' | 'failed';
  ai_description: string | null;
  ai_transcript: string | null;
  ai_tags: string[] | null;
  created_at: string;
  author?: Profile;
}

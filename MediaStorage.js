
import { supabase } from './supabase';

const BUCKET = 'worldlink-stories';

const ALLOWED_FOLDERS = [
  'avatars',
  'stories',
  'reels',
  'posts',
];

export async function uploadWorldLinkMedia({
  uri,
  folder,
  contentType,
}) {
  try {
    if (!uri) {
      throw new Error('No media file was selected.');
    }

    if (!ALLOWED_FOLDERS.includes(folder)) {
      throw new Error('Invalid media folder.');
    }

    // Get the currently signed-in user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      throw new Error('Please sign in before uploading media.');
    }

    // Read the selected local file
    const response = await fetch(uri);

    if (!response.ok) {
      throw new Error('Could not read the selected media.');
    }

    const fileBlob = await response.blob();

    const mimeType =
      contentType ||
      fileBlob.type ||
      'application/octet-stream';

    const extension =
      mimeType.split('/')[1]?.split(';')[0] || 'bin';

    const safeExtension = extension.replace(
      /[^a-zA-Z0-9]/g,
      ''
    );

    const fileName =
      `${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}.${safeExtension}`;

    // Each user's files go into their own folder
    const filePath =
      `${folder}/${user.id}/${fileName}`;

    // Upload to Supabase Storage
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .upload(filePath, fileBlob, {
        contentType: mimeType,
        upsert: false,
      });

    if (error) {
      throw error;
    }

    // Get the public media URL
    const { data: publicData } = supabase.storage
      .from(BUCKET)
      .getPublicUrl(data.path);

    return {
      success: true,
      path: data.path,
      url: publicData.publicUrl,
      folder,
      userId: user.id,
    };

  } catch (error) {
    console.error('WorldLink media upload:', error);

    return {
      success: false,
      error: error.message || 'Media upload failed.',
    };
  }
}

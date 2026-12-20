import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Directory, File as ExpoFile, Paths } from 'expo-file-system';

export interface PickedHeroImage {
  uri: string;
  label: string;
}

const HERO_ASPECT: [number, number] = [4, 3];

async function persistPickedUri(uri: string, index: number): Promise<string> {
  if (Platform.OS === 'web') return uri;
  try {
    const heroDir = new Directory(Paths.document, 'hero_photos');
    if (!heroDir.exists) {
      heroDir.create({ intermediates: true, idempotent: true });
    }
    const extMatch = uri.match(/\.(jpg|jpeg|png|webp|heic)(\?|$)/i);
    const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
    const sourceFile = new ExpoFile(uri);
    const destFile = new ExpoFile(heroDir, `hero_${Date.now()}_${index}.${ext}`);
    sourceFile.copy(destFile);
    return destFile.uri;
  } catch {
    return uri;
  }
}

function readFileAsCompressedDataUrl(file: File, cropToHero = false): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('파일 읽기 실패'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (typeof document === 'undefined' || typeof Image === 'undefined') {
        resolve(rawUrl);
        return;
      }
      const img = new window.Image();
      img.onload = () => {
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;

        if (cropToHero && img.width > 0 && img.height > 0) {
          const targetRatio = HERO_ASPECT[0] / HERO_ASPECT[1];
          const srcRatio = img.width / img.height;
          if (srcRatio > targetRatio) {
            sw = Math.round(img.height * targetRatio);
            sx = Math.round((img.width - sw) / 2);
          } else if (srcRatio < targetRatio) {
            sh = Math.round(img.width / targetRatio);
            sy = Math.round((img.height - sh) / 2);
          }
        }

        const maxW = 1400;
        const scale = sw > maxW ? maxW / sw : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(sw * scale));
        canvas.height = Math.max(1, Math.round(sh * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

async function pickImagesOnWeb(multiple: boolean, cropToHero: boolean): Promise<PickedHeroImage[]> {
  if (typeof document === 'undefined') return [];
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = multiple;
    input.onchange = async () => {
      const files = Array.from(input.files ?? []);
      if (files.length === 0) {
        resolve([]);
        return;
      }
      const results: PickedHeroImage[] = [];
      const limit = multiple ? 12 : 1;
      for (const file of files.slice(0, limit)) {
        try {
          const uri = await readFileAsCompressedDataUrl(file, cropToHero);
          results.push({ uri, label: '' });
        } catch {
          // skip unreadable file
        }
      }
      resolve(results);
    };
    input.click();
  });
}

/**
 * Picks a single image and opens the native 4:3 crop editor so the user can
 * frame the vehicle cleanly for the hero banner without unintended clipping.
 */
export async function pickCroppedHeroImage(): Promise<{
  photos: PickedHeroImage[];
  error?: string;
}> {
  if (Platform.OS === 'web') {
    const photos = await pickImagesOnWeb(false, true);
    return { photos };
  }

  try {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      return { photos: [], error: '사진 앨범 접근 권한을 허용해 주세요.' };
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: HERO_ASPECT,
      quality: 0.88,
    });

    if (result.canceled || !Array.isArray(result.assets) || result.assets.length === 0) {
      return { photos: [] };
    }

    const asset = result.assets[0];
    if (!asset?.uri) return { photos: [] };

    const savedUri = await persistPickedUri(asset.uri, 0);
    return { photos: [{ uri: savedUri, label: '' }] };
  } catch {
    return {
      photos: [],
      error: '사진 자르기 화면을 열지 못했습니다. 다시 시도해 주세요.',
    };
  }
}

/**
 * Picks multiple images from the device photo library via expo-image-picker
 * (native iOS/Android) or from the browser file dialog on web.
 * Labels default to empty so numeric system filenames are never displayed.
 */
export async function pickMultipleHeroImages(): Promise<{
  photos: PickedHeroImage[];
  error?: string;
}> {
  if (Platform.OS === 'web') {
    const photos = await pickImagesOnWeb(true, false);
    return { photos };
  }

  try {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      return { photos: [], error: '사진 앨범 접근 권한을 허용해 주세요.' };
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: 12,
      quality: 0.85,
      orderedSelection: true,
    });

    if (result.canceled || !Array.isArray(result.assets) || result.assets.length === 0) {
      return { photos: [] };
    }

    const photos: PickedHeroImage[] = [];
    for (let i = 0; i < result.assets.length; i++) {
      const asset = result.assets[i];
      if (!asset?.uri) continue;
      const savedUri = await persistPickedUri(asset.uri, i);
      photos.push({
        uri: savedUri,
        label: '',
      });
    }
    return { photos };
  } catch {
    return {
      photos: [],
      error: '사진 선택기를 열지 못했습니다. 새 APK 빌드 후 다시 시도해 주세요.',
    };
  }
}

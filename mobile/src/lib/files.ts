import { Directory, File, Paths } from 'expo-file-system';

const folder = () => new Directory(Paths.document, 'scan-photos');

/** The camera saves to a cache that the system may empty. A queued photo needs a permanent place. */
export async function keepPhoto(uri: string, scanId: string): Promise<string> {
  const directory = folder();
  directory.create({ idempotent: true, intermediates: true });
  const target = new File(directory, `${scanId}.jpg`);
  await new File(uri).copy(target, { overwrite: true });
  return target.uri;
}

export function deletePhoto(uri: string) {
  const file = new File(uri);
  if (file.exists) file.delete();
}

export async function photoForm(uri: string): Promise<FormData> {
  const form = new FormData();
  // Expo's fetch reads the bytes straight from the file object.
  form.append('photo', new File(uri) as unknown as Blob);
  return form;
}

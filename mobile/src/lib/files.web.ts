/** Browser preview only: photos stay in memory for as long as the tab is open. */
export const keepPhoto = async (uri: string, _scanId: string) => uri;

export const deletePhoto = (uri: string) => URL.revokeObjectURL(uri);

export async function photoForm(uri: string): Promise<FormData> {
  const form = new FormData();
  form.append('photo', await (await fetch(uri)).blob(), 'photo.jpg');
  return form;
}

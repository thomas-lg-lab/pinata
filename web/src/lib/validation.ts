/** PocketBase writes its own field errors in English whatever the language: each family gets a translated message. */
export function validationKey(code: string): 'error.required' | 'error.tooLong' | 'error.fileType' | 'error.invalid' {
  if (/required|empty/.test(code)) return 'error.required'
  if (/too_long|out_of_range|max|size_limit|too_many/.test(code)) return 'error.tooLong'
  if (/mime_type|invalid_file/.test(code)) return 'error.fileType'
  return 'error.invalid'
}

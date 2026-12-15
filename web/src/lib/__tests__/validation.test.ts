import { describe, expect, it } from 'vitest'
import { validationKey } from '../validation'

describe('validationKey', () => {
  it('names what is wrong for the codes guests and organizers can hit', () => {
    expect(validationKey('validation_required')).toBe('error.required')
    expect(validationKey('validation_length_empty_required')).toBe('error.required')
    expect(validationKey('validation_max_text_constraint')).toBe('error.tooLong')
    expect(validationKey('validation_length_out_of_range')).toBe('error.tooLong')
    expect(validationKey('validation_file_size_limit')).toBe('error.tooLong')
    expect(validationKey('validation_too_many_files')).toBe('error.tooLong')
    expect(validationKey('validation_invalid_mime_type')).toBe('error.fileType')
    expect(validationKey('validation_is_email')).toBe('error.invalid')
    expect(validationKey('validation_values_mismatch')).toBe('error.invalid')
  })
})

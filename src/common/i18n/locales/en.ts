import { ErrorCode } from '../../constants/error-codes';
import { SuccessCode } from '../../constants/success-codes';
import { OtpType } from '../../enums/otp-type.enum';
import { Locale } from '../locale.type';

export const en: Locale = {
  errors: {
    // ── Generic ──
    [ErrorCode.INTERNAL_SERVER_ERROR]: 'Something went wrong on our side. Please try again later.',
    [ErrorCode.BAD_REQUEST]: 'The request is invalid. Please check your input.',
    [ErrorCode.VALIDATION_FAILED]: 'Some fields are missing or invalid.',
    [ErrorCode.UNAUTHORIZED]: 'You are not signed in. Please sign in again.',
    [ErrorCode.FORBIDDEN]: 'You do not have permission to do this.',
    [ErrorCode.NOT_FOUND]: 'The requested resource was not found.',
    [ErrorCode.CONFLICT]: 'This value is already used.',
    [ErrorCode.PAYLOAD_TOO_LARGE]: 'The file or request is too large.',
    [ErrorCode.TOO_MANY_REQUESTS]: "You're moving too fast. Please wait a moment and try again.",
    [ErrorCode.SERVICE_UNAVAILABLE]: 'The service is temporarily unavailable.',

    // ── Group A: auth, profiles, upload, reference, health, common ──
    [ErrorCode.UPLOAD_FAILED]: 'The file could not be uploaded. Please try again.',
    [ErrorCode.AUTH_REFRESH_TOKEN_MISSING]: 'Your session has ended. Please sign in again.',
    [ErrorCode.AUTH_REFRESH_TOKEN_INVALID]:
      'Your session is invalid or has expired. Please sign in again.',
    [ErrorCode.AUTH_REFRESH_TOKEN_REUSED]:
      'For your security, all your sessions have been signed out. Please sign in again.',
    [ErrorCode.AUTH_SESSION_INVALID]:
      'Your session has expired or was signed out. Please sign in again.',
    [ErrorCode.AUTH_GOOGLE_NOT_CONFIGURED]: 'Google Sign-In is not available on this server.',
    [ErrorCode.AUTH_GOOGLE_TOKEN_INVALID]: 'Google sign-in failed. Please try again.',
    [ErrorCode.AUTH_GOOGLE_EMAIL_NOT_VERIFIED]: 'Your Google account email is not verified.',
    [ErrorCode.AUTH_CURRENT_PASSWORD_INCORRECT]: 'Your current password is incorrect.',
    [ErrorCode.AUTH_RESET_SESSION_INVALID]:
      'Your reset session has expired or is invalid. Please request a new code.',
    [ErrorCode.AUTH_OTP_COOLDOWN]: 'Please wait 60 seconds before requesting another code.',
    [ErrorCode.AUTH_OTP_SESSION_NOT_FOUND]:
      'No active verification code was found. Please request a new code.',
    [ErrorCode.AUTH_OTP_EXPIRED]: 'This code has expired. Please request a new code.',
    [ErrorCode.AUTH_OTP_TOO_MANY_ATTEMPTS]:
      'Too many incorrect attempts. Please request a new code.',
    [ErrorCode.AUTH_OTP_INVALID]: 'Invalid code. Attempts remaining: {{attemptsLeft}}.',
    [ErrorCode.PROFILE_PIN_REQUIRED]:
      'A 4- or 6-digit PIN is required to turn on the profile lock.',
    [ErrorCode.PROFILE_BASE_CURRENCY_LOCKED]:
      'The base currency cannot be changed once this profile has accounts or transactions.',
    [ErrorCode.PROFILE_PIN_ALREADY_SET]:
      'This profile already has a PIN. Use change PIN or reset PIN instead.',
    [ErrorCode.PROFILE_LOCK_REQUIRES_PIN_CHANGE]:
      'The lock of a PIN-protected profile cannot be turned off directly. Change or reset the PIN first.',
    [ErrorCode.PROFILE_LAST_PROFILE]:
      'You cannot delete your only profile. You must keep at least one.',
    [ErrorCode.PROFILE_PIN_INCORRECT]: 'Incorrect profile PIN.',
    [ErrorCode.PROFILE_CURRENT_PIN_REQUIRED]: 'Your current PIN is required to change it.',
    [ErrorCode.PROFILE_CURRENT_PIN_INCORRECT]: 'Your current PIN is incorrect.',
    [ErrorCode.PROFILE_PIN_NOT_CONFIGURED]: 'This profile has no PIN lock.',
    [ErrorCode.REFERENCE_COUNTRY_UNSUPPORTED]: "The country '{{code}}' is not supported.",
    [ErrorCode.REFERENCE_CURRENCY_UNSUPPORTED]: "The currency '{{code}}' is not supported.",
    [ErrorCode.REFERENCE_CURRENCY_COUNTRY_MISMATCH]:
      "The currency '{{currency}}' cannot be used in {{country}}.",
    [ErrorCode.CURRENCY_AMOUNT_NOT_POSITIVE]: 'The amount must be greater than 0.',
    [ErrorCode.CURRENCY_AMOUNT_PRECISION_INVALID]:
      'This amount has too many decimals for {{currency}} (maximum {{decimals}}).',
    [ErrorCode.CURRENCY_AMOUNT_BELOW_MINIMUM]:
      'The amount is below the minimum of {{min}} {{currency}}.',
    [ErrorCode.UPLOAD_FILE_MISSING]: 'No file was provided.',
    [ErrorCode.UPLOAD_IMAGE_TYPE_UNSUPPORTED]:
      'Unsupported file type. Allowed: images (JPEG, PNG, WebP, GIF).',
    [ErrorCode.UPLOAD_FILE_TYPE_UNSUPPORTED]:
      'Unsupported file type. Allowed: images (JPEG, PNG, WebP, GIF) and documents (PDF, DOC, DOCX).',
    [ErrorCode.UPLOAD_FILE_CONTENT_MISMATCH]: 'The file content does not match its type.',
    [ErrorCode.UPLOAD_IMAGE_TOO_LARGE]: 'Images must be 5 MB or smaller.',
    [ErrorCode.UPLOAD_DOCUMENT_TOO_LARGE]: 'Documents must be 10 MB or smaller.',
    [ErrorCode.AUTH_INVALID_CREDENTIALS]: 'The email or password is incorrect.',
    [ErrorCode.AUTH_TOKEN_EXPIRED]: 'Your session has expired. Please sign in again.',
    [ErrorCode.AUTH_USER_NOT_FOUND]: 'User not found.',
    [ErrorCode.AUTH_USER_ALREADY_EXISTS]: 'A user with this email already exists.',
    [ErrorCode.AUTH_OAUTH_PASSWORD_MISSING]:
      'This account was created with Google Sign-In. Sign in with Google or link a password.',
    [ErrorCode.AUTH_CANNOT_CHANGE_OAUTH_PASSWORD]:
      'This account was created with Google Sign-In. Use account linking to set a password.',
    [ErrorCode.PROFILE_NOT_FOUND]: 'Profile not found.',
    [ErrorCode.PROFILE_HEADER_MISSING]: 'The X-Profile-Id header is required for this operation.',
    [ErrorCode.PROFILE_ACCESS_DENIED]: 'You do not have access to this profile.',
    [ErrorCode.PROFILE_LOCKED]: 'This profile is locked. Enter its PIN to unlock it.',
    [ErrorCode.PROFILE_PIN_ATTEMPTS_EXCEEDED]:
      'Too many incorrect PIN attempts. Try again later or reset your PIN by email.',

    // ── Group B: accounts, funds, ledger ──
    [ErrorCode.ACCOUNT_NOT_FOUND]: 'Account not found.',
    [ErrorCode.ACCOUNT_ARCHIVED]: 'The account “{{name}}” is archived.',
    [ErrorCode.ACCOUNT_CURRENCY_MISMATCH]:
      'The account currency ({{currency}}) must match the profile’s base currency ({{profileCurrency}}).',
    [ErrorCode.ACCOUNT_AMOUNT_TOO_PRECISE]:
      'The amount {{amount}} has more decimals than {{currency}} allows.',
    [ErrorCode.ACCOUNT_TRANSFER_SAME_ACCOUNT]:
      'The source and destination accounts must be different.',
    [ErrorCode.ACCOUNT_TRANSFER_CURRENCY_MISMATCH]:
      'Transfers between accounts require the same currency (source: {{from}}, destination: {{to}}).',
    [ErrorCode.ACCOUNT_INSUFFICIENT_FUNDS]:
      'Insufficient funds in the account “{{name}}”. Available: {{available}}, required: {{required}}.',
    [ErrorCode.ACCOUNT_DEFAULT_REQUIRED]:
      'You cannot unset the default account directly. Set another account as default first.',
    [ErrorCode.ACCOUNT_ARCHIVED_CANNOT_BE_DEFAULT]: 'An archived account cannot be set as default.',
    [ErrorCode.ACCOUNT_DEFAULT_CANNOT_ARCHIVE]:
      'The default account cannot be archived. Set another account as default first.',
    [ErrorCode.ACCOUNT_DEFAULT_CANNOT_DELETE]:
      'The default account cannot be deleted. Set another account as default first.',
    [ErrorCode.ACCOUNT_NON_ZERO_BALANCE_ARCHIVE]:
      'An account with a non-zero balance ({{balance}}) cannot be archived. Transfer or adjust the remaining funds to zero first.',
    [ErrorCode.ACCOUNT_NON_ZERO_BALANCE_DELETE]:
      'An account with a non-zero balance ({{balance}}) cannot be deleted. Transfer or adjust the remaining funds to zero first.',
    [ErrorCode.ACCOUNT_HAS_TRANSACTIONS]:
      'The account “{{name}}” has {{count}} transaction(s) and cannot be deleted. Archive it instead to keep your history.',
    [ErrorCode.FUND_NOT_FOUND]: 'Fund not found.',
    [ErrorCode.FUND_TRANSFER_SAME_FUND]: 'Choose a different fund or a different account.',
    [ErrorCode.FUND_TRANSFER_ARCHIVED]: 'Transfers involving an archived fund are not allowed.',
    [ErrorCode.FUND_INSUFFICIENT_BALANCE]:
      'Insufficient fund balance. Available: {{available}}, requested: {{requested}}.',
    [ErrorCode.FUND_INSUFFICIENT_BALANCE_IN_ACCOUNT]:
      'The fund “{{fund}}” only holds {{available}} {{currency}} in the account “{{account}}”.',
    [ErrorCode.FUND_INSUFFICIENT_UNASSIGNED_CASH]:
      'Not enough unassigned cash in the account “{{account}}” ({{available}} {{currency}} not held by any fund). Choose a source fund instead.',
    [ErrorCode.FUND_ALLOCATION_FAILED]:
      'The transfer could not be allocated across accounts. Unallocated remainder: {{remaining}}.',
    [ErrorCode.FUND_SOURCE_ACCOUNT_REQUIRED]:
      'A source account is required when an initial amount is given.',
    [ErrorCode.FUND_DEFAULT_REQUIRED]:
      'You cannot unset the default fund directly. Set another fund as default first.',
    [ErrorCode.FUND_ARCHIVED_CANNOT_BE_DEFAULT]: 'An archived fund cannot be set as default.',
    [ErrorCode.FUND_DEFAULT_CANNOT_ARCHIVE]:
      'The default fund cannot be archived. Set another fund as default first.',
    [ErrorCode.FUND_DEFAULT_CANNOT_DELETE]:
      'The default fund cannot be deleted. Set another fund as default first.',
    [ErrorCode.FUND_NON_ZERO_BALANCE_ARCHIVE]:
      'A fund with a non-zero balance ({{balance}}) cannot be archived. Reallocate or spend the remaining balance first.',
    [ErrorCode.FUND_NON_ZERO_BALANCE_DELETE]:
      'A fund with a non-zero balance ({{balance}}) cannot be deleted. Reallocate or spend the remaining balance first.',
    [ErrorCode.FUND_HAS_TRANSACTIONS]:
      'The fund “{{name}}” has {{count}} transaction(s) and cannot be deleted. Archive it instead to keep your history.',

    // ── Group C: transactions, collections, templates, reports, dashboard ──
    [ErrorCode.TRANSACTION_NOT_FOUND]: 'Transaction not found.',
    [ErrorCode.TRANSACTION_TYPE_HAS_OWN_ENDPOINT]:
      "Transactions of type '{{type}}' have their own endpoint and cannot be created here.",
    [ErrorCode.TRANSACTION_CURRENCY_PROFILE_MISMATCH]:
      'The transaction currency ({{currency}}) must match the profile currency ({{profileCurrency}}).',
    [ErrorCode.TRANSACTION_CURRENCY_ACCOUNT_MISMATCH]:
      'The transaction currency ({{currency}}) does not match the account currency ({{accountCurrency}}).',
    [ErrorCode.TRANSACTION_ACCOUNT_NOT_FOUND]: 'The selected account was not found.',
    [ErrorCode.TRANSACTION_ACCOUNT_ARCHIVED]:
      'The account “{{name}}” is archived and cannot be used for transactions.',
    [ErrorCode.TRANSACTION_SPLIT_NOT_OUTFLOW]:
      'Split funding is only allowed on outgoing transactions, not “{{type}}”.',
    [ErrorCode.TRANSACTION_SPLIT_DUPLICATE_ACCOUNT]:
      'The same account cannot appear twice in split funding.',
    [ErrorCode.TRANSACTION_SPLIT_SUM_MISMATCH]:
      'The split amounts ({{total}}) do not add up to the transaction amount ({{amount}}).',
    [ErrorCode.TRANSACTION_SPLIT_ACCOUNT_NOT_FOUND]:
      'One or more split funding accounts were not found.',
    [ErrorCode.TRANSACTION_FUND_NOT_FOUND]: 'The selected fund was not found.',
    [ErrorCode.TRANSACTION_FUND_ARCHIVED]: 'The fund “{{name}}” is archived.',
    [ErrorCode.TRANSACTION_PLACE_NOT_FOUND]: 'The selected place was not found.',
    [ErrorCode.TRANSACTION_PLACE_ARCHIVED]: 'The place “{{name}}” is archived.',
    [ErrorCode.TRANSACTION_CATEGORY_NOT_FOUND]: 'The category “{{slug}}” was not found.',
    [ErrorCode.TRANSACTION_CATEGORY_ARCHIVED]: 'The category “{{name}}” is archived.',
    [ErrorCode.TRANSACTION_PEOPLE_NOT_FOUND]:
      'One or more selected people were not found in this profile.',
    [ErrorCode.TRANSACTION_TAGS_NOT_FOUND]: 'One or more selected tags were not found.',
    [ErrorCode.TRANSACTION_PEOPLE_NOT_EDITABLE]:
      'People cannot be changed on a “{{type}}” transaction.',
    [ErrorCode.TRANSACTION_ATTACHMENT_FILE_REQUIRED]: 'Please provide a file to attach.',
    [ErrorCode.TRANSACTION_ALREADY_REVERSED]: 'This transaction has already been reversed.',
    [ErrorCode.TRANSACTION_CANNOT_REVERSE_REVERSAL]: 'A reversal cannot itself be reversed.',
    [ErrorCode.TRANSACTION_REVERSAL_INSUFFICIENT_BALANCE]:
      'This transaction cannot be reversed: the money has already been spent.',
    [ErrorCode.COLLECTION_NOT_FOUND]: 'Collection not found.',
    [ErrorCode.COLLECTION_END_BEFORE_START]: 'The end date must be on or after the start date.',
    [ErrorCode.COLLECTION_ARCHIVED]: 'The collection “{{name}}” is archived.',
    [ErrorCode.COLLECTION_NOT_OPEN]: 'The collection “{{name}}” is {{status}}.',
    [ErrorCode.COLLECTION_ARCHIVED_CANNOT_FOCUS]:
      'An archived collection cannot be set as the active focus.',
    [ErrorCode.COLLECTION_FOCUS_UNTIL_PAST]: 'Choose today or a later date to end Focus Mode.',
    [ErrorCode.COLLECTION_HAS_TRANSACTIONS]:
      'This collection has transactions. It cannot be deleted, but you can archive it.',
    [ErrorCode.TEMPLATE_NOT_FOUND]: 'Template not found.',
    [ErrorCode.TEMPLATE_TYPE_NOT_ALLOWED]: 'Templates cannot use the type “{{type}}”.',
    [ErrorCode.TEMPLATE_REFERENCE_NOT_FOUND]:
      'A linked account, fund, collection or place was not found.',
    [ErrorCode.TEMPLATE_CATEGORY_NOT_FOUND]: 'The category “{{slug}}” was not found.',
    [ErrorCode.TEMPLATE_ARCHIVED_UPDATE]: 'An archived template cannot be edited.',
    [ErrorCode.TEMPLATE_ARCHIVED_EXECUTE]: 'An archived template cannot be used.',
    [ErrorCode.TEMPLATE_AMOUNT_REQUIRED]: 'Provide an amount in the template or when using it.',
    [ErrorCode.TEMPLATE_TO_ACCOUNT_REQUIRED]: 'Choose the account the money goes to.',
    [ErrorCode.TEMPLATE_PERSON_REQUIRED]: 'Choose who the gift is for or from.',
    [ErrorCode.TEMPLATE_ACCOUNT_REQUIRED]: 'Provide an account in the template or when using it.',
    [ErrorCode.REPORT_START_AFTER_END]: 'The start date must be on or before the end date.',

    // ── Group D: people, places, shared-funds, categories-tags ──
    [ErrorCode.PERSON_NOT_FOUND]: 'Contact not found.',
    [ErrorCode.PERSON_NO_ACTIVE_ACCOUNT]: 'No active account was found for this profile.',
    [ErrorCode.PERSON_REPAYMENT_EXCEEDS_DEBT]:
      "A repayment of {{amount}} is above the outstanding debt of {{outstanding}}. Set the overpayment to 'gift' or 'new_debt' to say what the extra {{extra}} is.",
    [ErrorCode.PERSON_NO_DEBT_TO_WRITE_OFF]: '{{name}} has no outstanding debt to write off.',
    [ErrorCode.PERSON_WRITE_OFF_EXCEEDS_DEBT]:
      'The write-off amount ({{amount}}) exceeds the outstanding debt ({{outstanding}}).',
    [ErrorCode.PERSON_ARCHIVE_WITH_DEBT]:
      'This contact still has a debt balance of {{balance}}. Settle or write off the remaining debt before archiving.',
    [ErrorCode.PERSON_DELETE_WITH_DEBT]:
      'This contact still has a debt balance of {{balance}}. Settle or write off the remaining debt before deleting.',
    [ErrorCode.PERSON_DELETE_HAS_TRANSACTIONS]:
      '{{name}} cannot be deleted because they have {{count}} transaction(s). Archive them instead to keep your financial history.',
    [ErrorCode.PLACE_NOT_FOUND]: 'Place not found.',
    [ErrorCode.PLACE_DELETE_HAS_TRANSACTIONS]:
      'This place has transaction history and cannot be deleted. Archive it instead to keep your history.',
    [ErrorCode.SHARED_FUND_NOT_FOUND]: 'Shared fund not found.',
    [ErrorCode.SHARED_FUND_ACCOUNT_NOT_FOUND]: 'Account not found in the active profile.',
    [ErrorCode.SHARED_FUND_LINKED_FUND_NOT_FOUND]: 'The selected fund was not found.',
    [ErrorCode.SHARED_FUND_INVALID_STATUS_TRANSITION]:
      "A shared fund cannot go from '{{from}}' to '{{to}}'.",
    [ErrorCode.SHARED_FUND_NON_ZERO_CLOSURE]:
      'This shared fund still holds {{balance}}. Distribute or refund the contributions before closing it.',
    [ErrorCode.SHARED_FUND_CANCEL_CLOSED]: 'A closed shared fund cannot be cancelled.',
    [ErrorCode.SHARED_FUND_DELETE_HAS_TRANSACTIONS]:
      'This shared fund has transaction history and cannot be deleted. Archive or cancel it instead.',
    [ErrorCode.SHARED_FUND_NOT_ACCEPTING_CONTRIBUTIONS]:
      "Contributions cannot be added to a shared fund with the status '{{status}}'.",
    [ErrorCode.SHARED_FUND_CONTRIBUTOR_NOT_FOUND]:
      'No contact or profile was found for this contributor.',
    [ErrorCode.SHARED_FUND_CONTRIBUTOR_REQUIRED]:
      'A contribution needs a contact, a registered profile or a temporary contributor name.',
    [ErrorCode.SHARED_FUND_NOT_ACCEPTING_WITHDRAWALS]:
      "Withdrawals cannot be recorded on a shared fund with the status '{{status}}'.",
    [ErrorCode.SHARED_FUND_WITHDRAWALS_NOT_ALLOWED]: 'This shared fund does not allow withdrawals.',
    [ErrorCode.SHARED_FUND_INSUFFICIENT_BALANCE]:
      'Not enough money in the shared fund. Available: {{available}}, requested: {{requested}}.',
    [ErrorCode.SHARED_FUND_CURRENCY_MISMATCH]:
      'Shared fund entries must be in your profile currency {{expected}}, not {{actual}}.',
    [ErrorCode.SHARED_FUND_NOT_ACCEPTING_REFUNDS]:
      "Refunds cannot be issued on a shared fund with the status '{{status}}'.",
    [ErrorCode.SHARED_FUND_NON_REFUNDABLE]:
      'This shared fund was created as non-refundable. Refunds are not allowed.',
    [ErrorCode.SHARED_FUND_CONTRIBUTION_NOT_FOUND]: 'Contribution not found in this shared fund.',
    [ErrorCode.SHARED_FUND_REFUND_NOT_CONTRIBUTION]: 'Only contributions can be refunded.',
    [ErrorCode.SHARED_FUND_ALREADY_REFUNDED]: 'This contribution has already been refunded.',
    [ErrorCode.SHARED_FUND_REFUND_ABOVE_CONTRIBUTED]:
      'The refundable balance is {{refundable}} {{currency}}.',
    [ErrorCode.SHARED_FUND_INSUFFICIENT_BALANCE_FOR_REFUND]:
      'Not enough money in the shared fund for this refund. Available: {{available}}, refund: {{refund}}.',
    [ErrorCode.SHARED_FUND_TEMP_CONTRIBUTOR_NOT_FOUND]:
      "No temporary contributions were found for '{{name}}'.",
    [ErrorCode.SHARED_FUND_PROMOTION_TARGET_REQUIRED]:
      'Provide a contact or a profile to promote this contributor to.',
    [ErrorCode.CATEGORY_NOT_FOUND]: 'Category not found.',
    [ErrorCode.CATEGORY_ALREADY_EXISTS]:
      "A category named '{{name}}' already exists in your profile.",
    [ErrorCode.CATEGORY_IN_USE]:
      "The category '{{name}}' is used by existing transactions and cannot be deleted. Archive it instead.",
    [ErrorCode.CATEGORY_SYSTEM_READ_ONLY]:
      'Default categories are read-only and cannot be changed.',
    [ErrorCode.CATEGORY_NOT_OWNED]: 'You can only manage categories owned by your active profile.',
    [ErrorCode.CATEGORY_SYSTEM_NOT_SHAREABLE]:
      'Default categories are available everywhere and cannot be shared.',
    [ErrorCode.CATEGORY_NOT_DEFAULT]:
      'Only default categories can be hidden. Archive your own categories instead.',
    [ErrorCode.TAG_NOT_FOUND]: 'Tag not found.',
    [ErrorCode.TAG_ALREADY_EXISTS]: "A tag named '{{name}}' already exists in your profile.",
    [ErrorCode.TAG_IN_USE]:
      "The tag '{{name}}' is used by existing transactions and cannot be deleted. Archive it instead.",
    [ErrorCode.TAG_SYSTEM_READ_ONLY]: 'Default tags are read-only and cannot be changed.',
    [ErrorCode.TAG_NOT_OWNED]: 'You can only manage tags owned by your active profile.',
    [ErrorCode.TAG_SYSTEM_NOT_SHAREABLE]:
      'Default tags are available everywhere and cannot be shared.',
    [ErrorCode.TAG_NOT_DEFAULT]: 'Only default tags can be hidden. Archive your own tags instead.',
    [ErrorCode.SHARE_TARGET_PROFILES_REQUIRED]:
      'Choose at least one of your other profiles to share with.',
    [ErrorCode.SHARE_TARGET_PROFILES_INVALID]:
      'One or more selected profiles are invalid or do not belong to your account.',
  },
  success: {
    // ── Generic ──
    [SuccessCode.OPERATION_SUCCESS]: 'Operation completed successfully.',

    // ── Group A: auth, profiles, upload, reference, health, common ──
    [SuccessCode.AUTH_REGISTERED]: 'Account created. Check your email for a verification code.',
    [SuccessCode.AUTH_LOGIN]: 'Signed in successfully. Welcome back!',
    [SuccessCode.AUTH_OTP_SENT]: 'A verification code has been sent to your email.',
    [SuccessCode.AUTH_EMAIL_VERIFIED]: 'Your email has been verified.',
    [SuccessCode.AUTH_PASSWORD_UPDATED]:
      'Password updated. Please sign in again with your new password.',
    [SuccessCode.AUTH_PASSWORD_RESET_REQUESTED]:
      'If an account exists for this email, a reset code has been sent.',
    [SuccessCode.AUTH_RESET_CODE_VERIFIED]: 'Code verified. You can now choose a new password.',
    [SuccessCode.AUTH_PASSWORD_RESET]:
      'Password reset. You can now sign in with your new password.',
    [SuccessCode.AUTH_ACCOUNT_LINKED]: 'Your email and password are now linked to your account.',
    [SuccessCode.AUTH_LOGOUT_ALL]: 'You have been signed out of all devices.',
    [SuccessCode.AUTH_ACCOUNT_DELETED]: 'Your account and its data have been deleted.',
    [SuccessCode.PROFILE_CREATED]: 'Profile created.',
    [SuccessCode.PROFILE_UPDATED]: 'Profile updated.',
    [SuccessCode.PROFILE_DELETED]: 'Profile deleted.',
    [SuccessCode.PROFILE_DEFAULT_SET]: 'Default profile updated.',
    [SuccessCode.PROFILE_AVATAR_UPDATED]: 'Profile picture updated.',
    [SuccessCode.PROFILE_UNLOCKED]: 'Profile unlocked.',
    [SuccessCode.PROFILE_PIN_UPDATED]: 'Profile PIN updated.',
    [SuccessCode.PROFILE_PIN_RESET_CODE_SENT]: 'A PIN reset code has been sent to your email.',
    [SuccessCode.PROFILE_PIN_RESET]: 'Profile PIN reset.',
    [SuccessCode.PROFILE_PIN_REMOVED]: 'Profile PIN removed.',
    [SuccessCode.AUTH_TOKEN_REFRESHED]: 'Session refreshed.',
    [SuccessCode.AUTH_LOGOUT]: 'You have been signed out.',
    [SuccessCode.FEEDBACK_SENT]: 'Thank you, your feedback was sent.',

    // ── Group B: accounts, funds, ledger ──
    [SuccessCode.ACCOUNT_CREATED]: 'Account created.',
    [SuccessCode.ACCOUNT_UPDATED]: 'Account updated.',
    [SuccessCode.ACCOUNT_SET_AS_DEFAULT]: 'Account set as default.',
    [SuccessCode.ACCOUNT_ARCHIVED]: 'Account archived.',
    [SuccessCode.ACCOUNT_UNARCHIVED]: 'Account restored.',
    [SuccessCode.ACCOUNT_DELETED]: 'Account deleted.',
    [SuccessCode.ACCOUNT_TRANSFER_COMPLETED]: 'Transfer between accounts completed.',
    [SuccessCode.ACCOUNT_RECONCILED]: 'Account balance reconciled.',
    [SuccessCode.ACCOUNT_ALREADY_RECONCILED]:
      'The account balance already matches the actual balance.',
    [SuccessCode.FUND_CREATED]: 'Fund created.',
    [SuccessCode.FUND_UPDATED]: 'Fund updated.',
    [SuccessCode.FUND_SET_AS_DEFAULT]: 'Fund set as default.',
    [SuccessCode.FUND_ARCHIVED]: 'Fund archived.',
    [SuccessCode.FUND_UNARCHIVED]: 'Fund restored.',
    [SuccessCode.FUND_DELETED]: 'Fund deleted.',
    [SuccessCode.FUND_TRANSFER_COMPLETED]: 'Transfer between funds completed.',
    [SuccessCode.FUND_DEPOSIT_COMPLETED]: 'Deposit into the fund recorded.',
    [SuccessCode.FUND_WITHDRAWAL_COMPLETED]: 'Withdrawal from the fund recorded.',
    [SuccessCode.FUND_ALLOCATED]: 'Money set aside in the fund.',
    [SuccessCode.FUND_RELEASED]: 'Money released from the fund.',

    // ── Group C: transactions, collections, templates, reports, dashboard ──
    [SuccessCode.TRANSACTION_CREATED]: 'Transaction recorded.',
    [SuccessCode.TRANSACTION_REVERSED]: 'Transaction reversed.',
    [SuccessCode.TRANSACTION_METADATA_UPDATED]: 'Transaction details updated.',
    [SuccessCode.TRANSACTION_ARCHIVED]: 'Transaction archived.',
    [SuccessCode.TRANSACTION_UNARCHIVED]: 'Transaction restored.',
    [SuccessCode.TRANSACTION_ATTACHMENT_UPLOADED]: 'Attachment added.',
    [SuccessCode.COLLECTION_CREATED]: 'Collection created.',
    [SuccessCode.COLLECTION_UPDATED]: 'Collection updated.',
    [SuccessCode.COLLECTION_FOCUSED]: 'Collection set as active focus.',
    [SuccessCode.COLLECTION_ENTRIES_ADDED]: 'Transactions added to the collection.',
    [SuccessCode.COLLECTION_ENTRIES_REMOVED]: 'Transactions removed from the collection.',
    [SuccessCode.COLLECTION_IMAGE_UPLOADED]: 'Collection cover updated.',
    [SuccessCode.COLLECTION_UNFOCUSED]: 'Collection removed from active focus.',
    [SuccessCode.COLLECTION_ARCHIVED]: 'Collection archived.',
    [SuccessCode.COLLECTION_UNARCHIVED]: 'Collection restored.',
    [SuccessCode.COLLECTION_DELETED]: 'Collection deleted.',
    [SuccessCode.TEMPLATE_CREATED]: 'Template created.',
    [SuccessCode.TEMPLATE_UPDATED]: 'Template updated.',
    [SuccessCode.TEMPLATE_ARCHIVED]: 'Template archived.',
    [SuccessCode.TEMPLATE_RESTORED]: 'Template restored.',
    [SuccessCode.TEMPLATE_EXECUTED]: 'Transaction recorded from template.',

    // ── Group D: people, places, shared-funds, categories-tags ──
    [SuccessCode.PERSON_CREATED]: 'Contact created.',
    [SuccessCode.PERSON_UPDATED]: 'Contact updated.',
    [SuccessCode.PERSON_ARCHIVED]: 'Contact archived.',
    [SuccessCode.PERSON_UNARCHIVED]: 'Contact restored.',
    [SuccessCode.PERSON_DELETED]: 'Contact deleted.',
    [SuccessCode.PERSON_IMAGE_UPLOADED]: 'Contact photo updated.',
    [SuccessCode.PERSON_LOAN_RECORDED]: 'Loan recorded.',
    [SuccessCode.PERSON_BORROWING_RECORDED]: 'Borrowing recorded.',
    [SuccessCode.PERSON_REPAYMENT_RECORDED]: 'Repayment recorded.',
    [SuccessCode.PERSON_GIFT_RECORDED]: 'Gift recorded.',
    [SuccessCode.PERSON_DEBT_WRITTEN_OFF]: 'Debt written off.',
    [SuccessCode.PLACE_CREATED]: 'Place created.',
    [SuccessCode.PLACE_UPDATED]: 'Place updated.',
    [SuccessCode.PLACE_ARCHIVED]: 'Place archived.',
    [SuccessCode.PLACE_UNARCHIVED]: 'Place restored.',
    [SuccessCode.PLACE_DELETED]: 'Place deleted.',
    [SuccessCode.PLACE_IMAGE_UPLOADED]: 'Place photo updated.',
    [SuccessCode.SHARED_FUND_CREATED]: 'Shared fund created.',
    [SuccessCode.SHARED_FUND_UPDATED]: 'Shared fund updated.',
    [SuccessCode.SHARED_FUND_ARCHIVED]: 'Shared fund archived.',
    [SuccessCode.SHARED_FUND_UNARCHIVED]: 'Shared fund restored.',
    [SuccessCode.SHARED_FUND_DELETED]: 'Shared fund deleted.',
    [SuccessCode.SHARED_FUND_CLOSED]: 'Shared fund closed.',
    [SuccessCode.SHARED_FUND_CANCELLED]: 'Shared fund cancelled.',
    [SuccessCode.SHARED_FUND_CONTRIBUTION_ADDED]: 'Contribution added.',
    [SuccessCode.SHARED_FUND_WITHDRAWAL_RECORDED]: 'Withdrawal recorded.',
    [SuccessCode.SHARED_FUND_CONTRIBUTION_REFUNDED]: 'Contribution refunded.',
    [SuccessCode.SHARED_FUND_ENTRY_UPDATED]: 'Entry updated.',
    [SuccessCode.SHARED_FUND_CONTRIBUTOR_RENAMED]: 'Contributor name updated.',
    [SuccessCode.SHARED_FUND_CONTRIBUTOR_PROMOTED]: 'Contributor linked to the contact or profile.',
    [SuccessCode.CATEGORY_CREATED]: 'Category created.',
    [SuccessCode.CATEGORY_UPDATED]: 'Category updated.',
    [SuccessCode.CATEGORY_ARCHIVED]: 'Category archived.',
    [SuccessCode.CATEGORY_UNARCHIVED]: 'Category restored.',
    [SuccessCode.CATEGORY_DELETED]: 'Category deleted.',
    [SuccessCode.CATEGORY_SHARING_UPDATED]: 'Category copied.',
    [SuccessCode.CATEGORY_HIDDEN]: 'Category hidden in this profile.',
    [SuccessCode.CATEGORY_SHOWN]: 'Category shown again.',
    [SuccessCode.TAG_CREATED]: 'Tag created.',
    [SuccessCode.TAG_UPDATED]: 'Tag updated.',
    [SuccessCode.TAG_ARCHIVED]: 'Tag archived.',
    [SuccessCode.TAG_UNARCHIVED]: 'Tag restored.',
    [SuccessCode.TAG_DELETED]: 'Tag deleted.',
    [SuccessCode.TAG_SHARING_UPDATED]: 'Tag copied.',
    [SuccessCode.TAG_HIDDEN]: 'Tag hidden in this profile.',
    [SuccessCode.TAG_SHOWN]: 'Tag shown again.',
  },
  email: {
    otp: {
      [OtpType.EMAIL_VERIFICATION]: {
        subject: 'CashBook Verification Code',
        title: 'Verify your email address',
        actionText: 'Enter this code in CashBook to confirm this email address is yours.',
        notice:
          'This code expires in <strong>15 minutes</strong>. If you didn’t create a CashBook account, you can ignore this email.',
      },
      [OtpType.PASSWORD_RESET]: {
        subject: 'CashBook Password Reset Code',
        title: 'Reset your password',
        actionText: 'Enter this code in CashBook to choose a new password.',
        notice:
          'This code expires in <strong>15 minutes</strong>. If you didn’t ask to reset your password, ignore this email. Your password stays the same.',
      },
      [OtpType.ACCOUNT_LINKING]: {
        subject: 'CashBook Account Linking Verification',
        title: 'Add a password to your account',
        actionText:
          'Enter this code in CashBook to sign in with this email and a password, as well as with Google.',
        notice:
          'This code expires in <strong>15 minutes</strong>. If you didn’t ask for this, ignore this email.',
      },
      [OtpType.PIN_RESET]: {
        subject: 'CashBook Profile PIN Reset Code',
        title: 'Reset your profile PIN',
        actionText: 'Enter this code in CashBook to set a new PIN for your profile.',
        notice:
          'This code expires in <strong>15 minutes</strong>. If you didn’t ask to reset your PIN, ignore this email. Your PIN stays the same.',
      },
    },
    footer:
      'You are receiving this email because a code was requested for this address in CashBook.',
  },
};

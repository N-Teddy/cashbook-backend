import { ErrorCode } from '../../constants/error-codes';
import { SuccessCode } from '../../constants/success-codes';
import { OtpType } from '../../enums/otp-type.enum';
import { Locale } from '../locale.type';

export const fr: Locale = {
  errors: {
    // ── Generic ──
    [ErrorCode.INTERNAL_SERVER_ERROR]:
      'Une erreur est survenue de notre côté. Veuillez réessayer plus tard.',
    [ErrorCode.BAD_REQUEST]: 'La requête est invalide. Veuillez vérifier vos informations.',
    [ErrorCode.VALIDATION_FAILED]: 'Certains champs sont manquants ou invalides.',
    [ErrorCode.UNAUTHORIZED]: "Vous n'êtes pas connecté. Veuillez vous reconnecter.",
    [ErrorCode.FORBIDDEN]: "Vous n'avez pas l'autorisation d'effectuer cette action.",
    [ErrorCode.NOT_FOUND]: "La ressource demandée n'a pas été trouvée.",
    [ErrorCode.CONFLICT]: 'Cette valeur est déjà utilisée.',
    [ErrorCode.PAYLOAD_TOO_LARGE]: 'Le fichier ou la requête est trop volumineux.',
    [ErrorCode.TOO_MANY_REQUESTS]:
      'Vous allez trop vite. Veuillez patienter un instant et réessayer.',
    [ErrorCode.SERVICE_UNAVAILABLE]: 'Le service est temporairement indisponible.',

    // ── Group A: auth, profiles, upload, reference, health, common ──
    [ErrorCode.UPLOAD_FAILED]: "Le fichier n'a pas pu être téléversé. Veuillez réessayer.",
    [ErrorCode.AUTH_REFRESH_TOKEN_MISSING]:
      'Votre session est terminée. Veuillez vous reconnecter.',
    [ErrorCode.AUTH_REFRESH_TOKEN_INVALID]:
      'Votre session est invalide ou a expiré. Veuillez vous reconnecter.',
    [ErrorCode.AUTH_REFRESH_TOKEN_REUSED]:
      'Par sécurité, toutes vos sessions ont été fermées. Veuillez vous reconnecter.',
    [ErrorCode.AUTH_SESSION_INVALID]:
      'Votre session a expiré ou a été fermée. Veuillez vous reconnecter.',
    [ErrorCode.AUTH_GOOGLE_NOT_CONFIGURED]:
      "La connexion avec Google n'est pas disponible sur ce serveur.",
    [ErrorCode.AUTH_GOOGLE_TOKEN_INVALID]: 'La connexion avec Google a échoué. Veuillez réessayer.',
    [ErrorCode.AUTH_GOOGLE_EMAIL_NOT_VERIFIED]:
      "L'adresse e-mail de votre compte Google n'est pas vérifiée.",
    [ErrorCode.AUTH_CURRENT_PASSWORD_INCORRECT]: 'Votre mot de passe actuel est incorrect.',
    [ErrorCode.AUTH_RESET_SESSION_INVALID]:
      'Votre session de réinitialisation a expiré ou est invalide. Veuillez demander un nouveau code.',
    [ErrorCode.AUTH_OTP_COOLDOWN]:
      'Veuillez patienter 60 secondes avant de demander un nouveau code.',
    [ErrorCode.AUTH_OTP_SESSION_NOT_FOUND]:
      "Aucun code de vérification actif n'a été trouvé. Veuillez demander un nouveau code.",
    [ErrorCode.AUTH_OTP_EXPIRED]: 'Ce code a expiré. Veuillez demander un nouveau code.',
    [ErrorCode.AUTH_OTP_TOO_MANY_ATTEMPTS]:
      'Trop de tentatives incorrectes. Veuillez demander un nouveau code.',
    [ErrorCode.AUTH_OTP_INVALID]: 'Code invalide. Tentatives restantes : {{attemptsLeft}}.',
    [ErrorCode.PROFILE_PIN_REQUIRED]:
      'Un code PIN à 4 ou 6 chiffres est requis pour activer le verrouillage du profil.',
    [ErrorCode.PROFILE_BASE_CURRENCY_LOCKED]:
      'La devise de base ne peut plus être modifiée une fois que ce profil contient des comptes ou des transactions.',
    [ErrorCode.PROFILE_PIN_ALREADY_SET]:
      'Ce profil a déjà un code PIN. Utilisez plutôt la modification ou la réinitialisation du PIN.',
    [ErrorCode.PROFILE_LOCK_REQUIRES_PIN_CHANGE]:
      "Le verrouillage d'un profil protégé par PIN ne peut pas être désactivé directement. Modifiez ou réinitialisez d'abord le PIN.",
    [ErrorCode.PROFILE_LAST_PROFILE]:
      'Vous ne pouvez pas supprimer votre unique profil. Vous devez en conserver au moins un.',
    [ErrorCode.PROFILE_PIN_INCORRECT]: 'Code PIN du profil incorrect.',
    [ErrorCode.PROFILE_CURRENT_PIN_REQUIRED]: 'Votre code PIN actuel est requis pour le modifier.',
    [ErrorCode.PROFILE_CURRENT_PIN_INCORRECT]: 'Votre code PIN actuel est incorrect.',
    [ErrorCode.PROFILE_PIN_NOT_CONFIGURED]: "Ce profil n'a pas de verrouillage par code PIN.",
    [ErrorCode.REFERENCE_COUNTRY_UNSUPPORTED]: "Le pays « {{code}} » n'est pas pris en charge.",
    [ErrorCode.REFERENCE_CURRENCY_UNSUPPORTED]: "La devise « {{code}} » n'est pas prise en charge.",
    [ErrorCode.REFERENCE_CURRENCY_COUNTRY_MISMATCH]:
      'La devise « {{currency}} » ne peut pas être utilisée pour le pays {{country}}.',
    [ErrorCode.CURRENCY_AMOUNT_NOT_POSITIVE]: 'Le montant doit être supérieur à 0.',
    [ErrorCode.CURRENCY_AMOUNT_PRECISION_INVALID]:
      'Ce montant a trop de décimales pour la devise {{currency}} (maximum {{decimals}}).',
    [ErrorCode.CURRENCY_AMOUNT_BELOW_MINIMUM]:
      'Le montant est inférieur au minimum de {{min}} {{currency}}.',
    [ErrorCode.UPLOAD_FILE_MISSING]: "Aucun fichier n'a été fourni.",
    [ErrorCode.UPLOAD_IMAGE_TYPE_UNSUPPORTED]:
      'Type de fichier non pris en charge. Formats acceptés : images (JPEG, PNG, WebP, GIF).',
    [ErrorCode.UPLOAD_FILE_TYPE_UNSUPPORTED]:
      'Type de fichier non pris en charge. Formats acceptés : images (JPEG, PNG, WebP, GIF) et documents (PDF, DOC, DOCX).',
    [ErrorCode.UPLOAD_FILE_CONTENT_MISMATCH]: 'Le contenu du fichier ne correspond pas à son type.',
    [ErrorCode.UPLOAD_IMAGE_TOO_LARGE]: 'Les images ne doivent pas dépasser 5 Mo.',
    [ErrorCode.UPLOAD_DOCUMENT_TOO_LARGE]: 'Les documents ne doivent pas dépasser 10 Mo.',
    [ErrorCode.AUTH_INVALID_CREDENTIALS]: "L'adresse e-mail ou le mot de passe est incorrect.",
    [ErrorCode.AUTH_TOKEN_EXPIRED]: 'Votre session a expiré. Veuillez vous reconnecter.',
    [ErrorCode.AUTH_USER_NOT_FOUND]: 'Utilisateur introuvable.',
    [ErrorCode.AUTH_USER_ALREADY_EXISTS]: 'Un utilisateur avec cette adresse e-mail existe déjà.',
    [ErrorCode.AUTH_OAUTH_PASSWORD_MISSING]:
      'Ce compte a été créé avec Google. Connectez-vous avec Google ou associez un mot de passe.',
    [ErrorCode.AUTH_CANNOT_CHANGE_OAUTH_PASSWORD]:
      'Ce compte a été créé avec Google. Utilisez l’association de compte pour définir un mot de passe.',
    [ErrorCode.PROFILE_NOT_FOUND]: 'Profil introuvable.',
    [ErrorCode.PROFILE_HEADER_MISSING]: "L'en-tête X-Profile-Id est requis pour cette opération.",
    [ErrorCode.PROFILE_ACCESS_DENIED]: "Vous n'avez pas accès à ce profil.",
    [ErrorCode.PROFILE_LOCKED]:
      'Ce profil est verrouillé. Saisissez son code PIN pour le déverrouiller.',
    [ErrorCode.PROFILE_PIN_ATTEMPTS_EXCEEDED]:
      'Trop de tentatives de code PIN incorrectes. Réessayez plus tard ou réinitialisez votre PIN par e-mail.',

    // ── Group B: accounts, funds, ledger ──
    [ErrorCode.ACCOUNT_NOT_FOUND]: 'Compte introuvable.',
    [ErrorCode.ACCOUNT_ARCHIVED]: 'Le compte « {{name}} » est archivé.',
    [ErrorCode.ACCOUNT_CURRENCY_MISMATCH]:
      'La devise du compte ({{currency}}) doit correspondre à la devise de base du profil ({{profileCurrency}}).',
    [ErrorCode.ACCOUNT_AMOUNT_TOO_PRECISE]:
      'Le montant {{amount}} comporte plus de décimales que n’en autorise la devise {{currency}}.',
    [ErrorCode.ACCOUNT_TRANSFER_SAME_ACCOUNT]:
      'Les comptes source et destination doivent être différents.',
    [ErrorCode.ACCOUNT_TRANSFER_CURRENCY_MISMATCH]:
      'Les transferts entre comptes exigent la même devise (source : {{from}}, destination : {{to}}).',
    [ErrorCode.ACCOUNT_INSUFFICIENT_FUNDS]:
      'Fonds insuffisants sur le compte « {{name}} ». Disponible : {{available}}, requis : {{required}}.',
    [ErrorCode.ACCOUNT_DEFAULT_REQUIRED]:
      'Vous ne pouvez pas retirer directement le compte par défaut. Définissez d’abord un autre compte par défaut.',
    [ErrorCode.ACCOUNT_ARCHIVED_CANNOT_BE_DEFAULT]:
      'Un compte archivé ne peut pas être défini par défaut.',
    [ErrorCode.ACCOUNT_DEFAULT_CANNOT_ARCHIVE]:
      'Le compte par défaut ne peut pas être archivé. Définissez d’abord un autre compte par défaut.',
    [ErrorCode.ACCOUNT_DEFAULT_CANNOT_DELETE]:
      'Le compte par défaut ne peut pas être supprimé. Définissez d’abord un autre compte par défaut.',
    [ErrorCode.ACCOUNT_NON_ZERO_BALANCE_ARCHIVE]:
      'Un compte dont le solde n’est pas nul ({{balance}}) ne peut pas être archivé. Transférez ou ajustez d’abord les fonds restants à zéro.',
    [ErrorCode.ACCOUNT_NON_ZERO_BALANCE_DELETE]:
      'Un compte dont le solde n’est pas nul ({{balance}}) ne peut pas être supprimé. Transférez ou ajustez d’abord les fonds restants à zéro.',
    [ErrorCode.ACCOUNT_HAS_TRANSACTIONS]:
      'Le compte « {{name}} » contient {{count}} transaction(s) et ne peut pas être supprimé. Archivez-le plutôt pour conserver votre historique.',
    [ErrorCode.FUND_NOT_FOUND]: 'Fonds introuvable.',
    [ErrorCode.FUND_TRANSFER_SAME_FUND]: 'Choisissez un autre fonds ou un autre compte.',
    [ErrorCode.FUND_TRANSFER_ARCHIVED]:
      'Les transferts impliquant un fonds archivé ne sont pas autorisés.',
    [ErrorCode.FUND_INSUFFICIENT_BALANCE]:
      'Solde du fonds insuffisant. Disponible : {{available}}, demandé : {{requested}}.',
    [ErrorCode.FUND_INSUFFICIENT_BALANCE_IN_ACCOUNT]:
      'Le fonds « {{fund}} » ne dispose que de {{available}} {{currency}} sur le compte « {{account}} ».',
    [ErrorCode.FUND_INSUFFICIENT_UNASSIGNED_CASH]:
      'Pas assez de liquidités non affectées sur le compte « {{account}} » ({{available}} {{currency}} hors de tout fonds). Choisissez plutôt un fonds source.',
    [ErrorCode.FUND_ALLOCATION_FAILED]:
      'Le transfert n’a pas pu être réparti entre les comptes. Reste non réparti : {{remaining}}.',
    [ErrorCode.FUND_SOURCE_ACCOUNT_REQUIRED]:
      'Un compte source est requis lorsqu’un montant initial est indiqué.',
    [ErrorCode.FUND_DEFAULT_REQUIRED]:
      'Vous ne pouvez pas retirer directement le fonds par défaut. Définissez d’abord un autre fonds par défaut.',
    [ErrorCode.FUND_ARCHIVED_CANNOT_BE_DEFAULT]:
      'Un fonds archivé ne peut pas être défini par défaut.',
    [ErrorCode.FUND_DEFAULT_CANNOT_ARCHIVE]:
      'Le fonds par défaut ne peut pas être archivé. Définissez d’abord un autre fonds par défaut.',
    [ErrorCode.FUND_DEFAULT_CANNOT_DELETE]:
      'Le fonds par défaut ne peut pas être supprimé. Définissez d’abord un autre fonds par défaut.',
    [ErrorCode.FUND_NON_ZERO_BALANCE_ARCHIVE]:
      'Un fonds dont le solde n’est pas nul ({{balance}}) ne peut pas être archivé. Réaffectez ou dépensez d’abord le solde restant.',
    [ErrorCode.FUND_NON_ZERO_BALANCE_DELETE]:
      'Un fonds dont le solde n’est pas nul ({{balance}}) ne peut pas être supprimé. Réaffectez ou dépensez d’abord le solde restant.',
    [ErrorCode.FUND_HAS_TRANSACTIONS]:
      'Le fonds « {{name}} » contient {{count}} transaction(s) et ne peut pas être supprimé. Archivez-le plutôt pour conserver votre historique.',

    // ── Group C: transactions, collections, templates, reports, dashboard ──
    [ErrorCode.TRANSACTION_NOT_FOUND]: 'Transaction introuvable.',
    [ErrorCode.TRANSACTION_TYPE_HAS_OWN_ENDPOINT]:
      'Les transactions de type « {{type}} » ont leur propre point d’accès et ne peuvent pas être créées ici.',
    [ErrorCode.TRANSACTION_CURRENCY_PROFILE_MISMATCH]:
      'La devise de la transaction ({{currency}}) doit correspondre à celle du profil ({{profileCurrency}}).',
    [ErrorCode.TRANSACTION_CURRENCY_ACCOUNT_MISMATCH]:
      'La devise de la transaction ({{currency}}) ne correspond pas à celle du compte ({{accountCurrency}}).',
    [ErrorCode.TRANSACTION_ACCOUNT_NOT_FOUND]: 'Le compte sélectionné est introuvable.',
    [ErrorCode.TRANSACTION_ACCOUNT_ARCHIVED]:
      'Le compte « {{name}} » est archivé et ne peut pas être utilisé pour des transactions.',
    [ErrorCode.TRANSACTION_SPLIT_NOT_OUTFLOW]:
      'Le financement fractionné n’est autorisé que pour les sorties d’argent, pas pour « {{type}} ».',
    [ErrorCode.TRANSACTION_SPLIT_DUPLICATE_ACCOUNT]:
      'Un même compte ne peut pas apparaître deux fois dans un financement fractionné.',
    [ErrorCode.TRANSACTION_SPLIT_SUM_MISMATCH]:
      'La somme des montants fractionnés ({{total}}) ne correspond pas au montant de la transaction ({{amount}}).',
    [ErrorCode.TRANSACTION_SPLIT_ACCOUNT_NOT_FOUND]:
      'Un ou plusieurs comptes du financement fractionné sont introuvables.',
    [ErrorCode.TRANSACTION_FUND_NOT_FOUND]: 'Le fonds sélectionné est introuvable.',
    [ErrorCode.TRANSACTION_FUND_ARCHIVED]: 'Le fonds « {{name}} » est archivé.',
    [ErrorCode.TRANSACTION_PLACE_NOT_FOUND]: 'Le lieu sélectionné est introuvable.',
    [ErrorCode.TRANSACTION_PLACE_ARCHIVED]: 'Le lieu « {{name}} » est archivé.',
    [ErrorCode.TRANSACTION_CATEGORY_NOT_FOUND]: 'La catégorie « {{slug}} » est introuvable.',
    [ErrorCode.TRANSACTION_CATEGORY_ARCHIVED]: 'La catégorie « {{name}} » est archivée.',
    [ErrorCode.TRANSACTION_PEOPLE_NOT_FOUND]:
      'Une ou plusieurs personnes sélectionnées sont introuvables dans ce profil.',
    [ErrorCode.TRANSACTION_TAGS_NOT_FOUND]:
      'Une ou plusieurs étiquettes sélectionnées sont introuvables.',
    [ErrorCode.TRANSACTION_PEOPLE_NOT_EDITABLE]:
      'Les personnes ne peuvent pas être modifiées sur une transaction de type « {{type}} ».',
    [ErrorCode.TRANSACTION_ATTACHMENT_FILE_REQUIRED]: 'Veuillez fournir un fichier à joindre.',
    [ErrorCode.TRANSACTION_ALREADY_REVERSED]: 'Cette transaction a déjà été annulée.',
    [ErrorCode.TRANSACTION_CANNOT_REVERSE_REVERSAL]:
      'Une annulation ne peut pas elle-même être annulée.',
    [ErrorCode.TRANSACTION_REVERSAL_INSUFFICIENT_BALANCE]:
      'Cette transaction ne peut pas être annulée : l’argent a déjà été dépensé.',
    [ErrorCode.COLLECTION_NOT_FOUND]: 'Collection introuvable.',
    [ErrorCode.COLLECTION_END_BEFORE_START]:
      'La date de fin doit être identique ou postérieure à la date de début.',
    [ErrorCode.COLLECTION_ARCHIVED]: 'La collection « {{name}} » est archivée.',
    [ErrorCode.COLLECTION_NOT_OPEN]: 'La collection « {{name}} » a le statut {{status}}.',
    [ErrorCode.COLLECTION_ARCHIVED_CANNOT_FOCUS]:
      'Une collection archivée ne peut pas devenir la collection active.',
    [ErrorCode.COLLECTION_FOCUS_UNTIL_PAST]:
      'Choisissez aujourd’hui ou une date ultérieure pour la fin du mode Focus.',
    [ErrorCode.COLLECTION_HAS_TRANSACTIONS]:
      'Cette collection contient des transactions. Elle ne peut pas être supprimée, mais vous pouvez l’archiver.',
    [ErrorCode.TEMPLATE_NOT_FOUND]: 'Modèle introuvable.',
    [ErrorCode.TEMPLATE_TYPE_NOT_ALLOWED]:
      'Les modèles ne peuvent pas utiliser le type « {{type}} ».',
    [ErrorCode.TEMPLATE_REFERENCE_NOT_FOUND]:
      'Un compte, fonds, collection ou lieu lié est introuvable.',
    [ErrorCode.TEMPLATE_CATEGORY_NOT_FOUND]: 'La catégorie « {{slug}} » est introuvable.',
    [ErrorCode.TEMPLATE_ARCHIVED_UPDATE]: 'Un modèle archivé ne peut pas être modifié.',
    [ErrorCode.TEMPLATE_ARCHIVED_EXECUTE]: 'Un modèle archivé ne peut pas être utilisé.',
    [ErrorCode.TEMPLATE_AMOUNT_REQUIRED]:
      'Indiquez un montant dans le modèle ou lors de son utilisation.',
    [ErrorCode.TEMPLATE_TO_ACCOUNT_REQUIRED]: 'Choisissez le compte qui reçoit l’argent.',
    [ErrorCode.TEMPLATE_PERSON_REQUIRED]: 'Choisissez la personne qui donne ou reçoit le cadeau.',
    [ErrorCode.TEMPLATE_ACCOUNT_REQUIRED]:
      'Indiquez un compte dans le modèle ou lors de son utilisation.',
    [ErrorCode.REPORT_START_AFTER_END]:
      'La date de début doit être identique ou antérieure à la date de fin.',

    // ── Group D: people, places, shared-funds, categories-tags ──
    [ErrorCode.PERSON_NOT_FOUND]: 'Contact introuvable.',
    [ErrorCode.PERSON_NO_ACTIVE_ACCOUNT]: 'Aucun compte actif n’a été trouvé pour ce profil.',
    [ErrorCode.PERSON_REPAYMENT_EXCEEDS_DEBT]:
      'Un remboursement de {{amount}} dépasse la dette restante de {{outstanding}}. Indiquez « gift » ou « new_debt » pour le trop-perçu afin de préciser la nature des {{extra}} supplémentaires.',
    [ErrorCode.PERSON_NO_DEBT_TO_WRITE_OFF]: '{{name}} n’a aucune dette restante à annuler.',
    [ErrorCode.PERSON_WRITE_OFF_EXCEEDS_DEBT]:
      'Le montant à annuler ({{amount}}) dépasse la dette restante ({{outstanding}}).',
    [ErrorCode.PERSON_ARCHIVE_WITH_DEBT]:
      'Ce contact a encore un solde de dette de {{balance}}. Réglez ou annulez la dette restante avant de l’archiver.',
    [ErrorCode.PERSON_DELETE_WITH_DEBT]:
      'Ce contact a encore un solde de dette de {{balance}}. Réglez ou annulez la dette restante avant de le supprimer.',
    [ErrorCode.PERSON_DELETE_HAS_TRANSACTIONS]:
      '{{name}} ne peut pas être supprimé car {{count}} transaction(s) y sont associées. Archivez ce contact pour conserver votre historique financier.',
    [ErrorCode.PLACE_NOT_FOUND]: 'Lieu introuvable.',
    [ErrorCode.PLACE_DELETE_HAS_TRANSACTIONS]:
      'Ce lieu possède un historique de transactions et ne peut pas être supprimé. Archivez-le pour conserver votre historique.',
    [ErrorCode.SHARED_FUND_NOT_FOUND]: 'Fonds partagé introuvable.',
    [ErrorCode.SHARED_FUND_ACCOUNT_NOT_FOUND]: 'Compte introuvable dans le profil actif.',
    [ErrorCode.SHARED_FUND_LINKED_FUND_NOT_FOUND]: 'Le fonds sélectionné est introuvable.',
    [ErrorCode.SHARED_FUND_INVALID_STATUS_TRANSITION]:
      'Un fonds partagé ne peut pas passer de « {{from}} » à « {{to}} ».',
    [ErrorCode.SHARED_FUND_NON_ZERO_CLOSURE]:
      'Ce fonds partagé contient encore {{balance}}. Répartissez ou remboursez les contributions avant de le clôturer.',
    [ErrorCode.SHARED_FUND_CANCEL_CLOSED]: 'Un fonds partagé clôturé ne peut pas être annulé.',
    [ErrorCode.SHARED_FUND_DELETE_HAS_TRANSACTIONS]:
      'Ce fonds partagé possède un historique de transactions et ne peut pas être supprimé. Archivez-le ou annulez-le.',
    [ErrorCode.SHARED_FUND_NOT_ACCEPTING_CONTRIBUTIONS]:
      'Impossible d’ajouter une contribution à un fonds partagé au statut « {{status}} ».',
    [ErrorCode.SHARED_FUND_CONTRIBUTOR_NOT_FOUND]:
      'Aucun contact ni profil n’a été trouvé pour ce contributeur.',
    [ErrorCode.SHARED_FUND_CONTRIBUTOR_REQUIRED]:
      'Une contribution nécessite un contact, un profil enregistré ou un nom de contributeur temporaire.',
    [ErrorCode.SHARED_FUND_NOT_ACCEPTING_WITHDRAWALS]:
      'Impossible d’enregistrer un retrait sur un fonds partagé au statut « {{status}} ».',
    [ErrorCode.SHARED_FUND_WITHDRAWALS_NOT_ALLOWED]:
      'Ce fonds partagé n’autorise pas les retraits.',
    [ErrorCode.SHARED_FUND_INSUFFICIENT_BALANCE]:
      'Solde insuffisant dans le fonds partagé. Disponible : {{available}}, demandé : {{requested}}.',
    [ErrorCode.SHARED_FUND_CURRENCY_MISMATCH]:
      'Les opérations du fonds partagé doivent être dans la devise de votre profil ({{expected}}), et non en {{actual}}.',
    [ErrorCode.SHARED_FUND_NOT_ACCEPTING_REFUNDS]:
      'Impossible d’effectuer un remboursement sur un fonds partagé au statut « {{status}} ».',
    [ErrorCode.SHARED_FUND_NON_REFUNDABLE]:
      'Ce fonds partagé a été créé comme non remboursable. Les remboursements ne sont pas autorisés.',
    [ErrorCode.SHARED_FUND_CONTRIBUTION_NOT_FOUND]:
      'Contribution introuvable dans ce fonds partagé.',
    [ErrorCode.SHARED_FUND_REFUND_NOT_CONTRIBUTION]:
      'Seules les contributions peuvent être remboursées.',
    [ErrorCode.SHARED_FUND_ALREADY_REFUNDED]: 'Cette contribution a déjà été remboursée.',
    [ErrorCode.SHARED_FUND_REFUND_ABOVE_CONTRIBUTED]:
      'Le solde remboursable est de {{refundable}} {{currency}}.',
    [ErrorCode.SHARED_FUND_INSUFFICIENT_BALANCE_FOR_REFUND]:
      'Solde insuffisant dans le fonds partagé pour ce remboursement. Disponible : {{available}}, remboursement : {{refund}}.',
    [ErrorCode.SHARED_FUND_TEMP_CONTRIBUTOR_NOT_FOUND]:
      'Aucune contribution temporaire n’a été trouvée pour « {{name}} ».',
    [ErrorCode.SHARED_FUND_PROMOTION_TARGET_REQUIRED]:
      'Indiquez un contact ou un profil vers lequel promouvoir ce contributeur.',
    [ErrorCode.CATEGORY_NOT_FOUND]: 'Catégorie introuvable.',
    [ErrorCode.CATEGORY_ALREADY_EXISTS]:
      'Une catégorie nommée « {{name}} » existe déjà dans votre profil.',
    [ErrorCode.CATEGORY_IN_USE]:
      'La catégorie « {{name}} » est utilisée par des transactions et ne peut pas être supprimée. Archivez-la.',
    [ErrorCode.CATEGORY_SYSTEM_READ_ONLY]:
      'Les catégories par défaut sont en lecture seule et ne peuvent pas être modifiées.',
    [ErrorCode.CATEGORY_NOT_OWNED]:
      'Vous ne pouvez gérer que les catégories de votre profil actif.',
    [ErrorCode.CATEGORY_SYSTEM_NOT_SHAREABLE]:
      'Les catégories par défaut sont disponibles partout et ne peuvent pas être partagées.',
    [ErrorCode.CATEGORY_NOT_DEFAULT]:
      'Seules les catégories par défaut peuvent être masquées. Archivez plutôt vos propres catégories.',
    [ErrorCode.TAG_NOT_FOUND]: 'Étiquette introuvable.',
    [ErrorCode.TAG_ALREADY_EXISTS]:
      'Une étiquette nommée « {{name}} » existe déjà dans votre profil.',
    [ErrorCode.TAG_IN_USE]:
      'L’étiquette « {{name}} » est utilisée par des transactions et ne peut pas être supprimée. Archivez-la.',
    [ErrorCode.TAG_SYSTEM_READ_ONLY]:
      'Les étiquettes par défaut sont en lecture seule et ne peuvent pas être modifiées.',
    [ErrorCode.TAG_NOT_OWNED]: 'Vous ne pouvez gérer que les étiquettes de votre profil actif.',
    [ErrorCode.TAG_SYSTEM_NOT_SHAREABLE]:
      'Les étiquettes par défaut sont disponibles partout et ne peuvent pas être partagées.',
    [ErrorCode.TAG_NOT_DEFAULT]:
      'Seules les étiquettes par défaut peuvent être masquées. Archivez plutôt vos propres étiquettes.',
    [ErrorCode.SHARE_TARGET_PROFILES_REQUIRED]:
      'Choisissez au moins un autre de vos profils avec lequel partager.',
    [ErrorCode.SHARE_TARGET_PROFILES_INVALID]:
      'Un ou plusieurs profils sélectionnés sont invalides ou n’appartiennent pas à votre compte.',
  },
  success: {
    // ── Generic ──
    [SuccessCode.OPERATION_SUCCESS]: 'Opération effectuée avec succès.',

    // ── Group A: auth, profiles, upload, reference, health, common ──
    [SuccessCode.AUTH_REGISTERED]:
      'Compte créé. Consultez vos e-mails pour obtenir votre code de vérification.',
    [SuccessCode.AUTH_LOGIN]: 'Connexion réussie. Bon retour !',
    [SuccessCode.AUTH_OTP_SENT]: 'Un code de vérification a été envoyé à votre adresse e-mail.',
    [SuccessCode.AUTH_EMAIL_VERIFIED]: 'Votre adresse e-mail a été vérifiée.',
    [SuccessCode.AUTH_PASSWORD_UPDATED]:
      'Mot de passe modifié. Veuillez vous reconnecter avec votre nouveau mot de passe.',
    [SuccessCode.AUTH_PASSWORD_RESET_REQUESTED]:
      'Si un compte existe pour cette adresse e-mail, un code de réinitialisation a été envoyé.',
    [SuccessCode.AUTH_RESET_CODE_VERIFIED]:
      'Code vérifié. Vous pouvez maintenant choisir un nouveau mot de passe.',
    [SuccessCode.AUTH_PASSWORD_RESET]:
      'Mot de passe réinitialisé. Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.',
    [SuccessCode.AUTH_ACCOUNT_LINKED]:
      'Votre adresse e-mail et votre mot de passe sont désormais associés à votre compte.',
    [SuccessCode.AUTH_LOGOUT_ALL]: 'Vous avez été déconnecté de tous vos appareils.',
    [SuccessCode.AUTH_ACCOUNT_DELETED]: 'Votre compte et ses données ont été supprimés.',
    [SuccessCode.PROFILE_CREATED]: 'Profil créé.',
    [SuccessCode.PROFILE_UPDATED]: 'Profil mis à jour.',
    [SuccessCode.PROFILE_DELETED]: 'Profil supprimé.',
    [SuccessCode.PROFILE_DEFAULT_SET]: 'Profil par défaut mis à jour.',
    [SuccessCode.PROFILE_AVATAR_UPDATED]: 'Photo de profil mise à jour.',
    [SuccessCode.PROFILE_UNLOCKED]: 'Profil déverrouillé.',
    [SuccessCode.PROFILE_PIN_UPDATED]: 'Code PIN du profil modifié.',
    [SuccessCode.PROFILE_PIN_RESET_CODE_SENT]:
      'Un code de réinitialisation du PIN a été envoyé à votre adresse e-mail.',
    [SuccessCode.PROFILE_PIN_RESET]: 'Code PIN du profil réinitialisé.',
    [SuccessCode.PROFILE_PIN_REMOVED]: 'Code PIN du profil supprimé.',
    [SuccessCode.AUTH_TOKEN_REFRESHED]: 'Session actualisée.',
    [SuccessCode.AUTH_LOGOUT]: 'Vous avez été déconnecté.',
    [SuccessCode.FEEDBACK_SENT]: 'Merci, votre message a été envoyé.',

    // ── Group B: accounts, funds, ledger ──
    [SuccessCode.ACCOUNT_CREATED]: 'Compte créé.',
    [SuccessCode.ACCOUNT_UPDATED]: 'Compte mis à jour.',
    [SuccessCode.ACCOUNT_SET_AS_DEFAULT]: 'Compte défini par défaut.',
    [SuccessCode.ACCOUNT_ARCHIVED]: 'Compte archivé.',
    [SuccessCode.ACCOUNT_UNARCHIVED]: 'Compte désarchivé.',
    [SuccessCode.ACCOUNT_DELETED]: 'Compte supprimé.',
    [SuccessCode.ACCOUNT_TRANSFER_COMPLETED]: 'Transfert entre comptes effectué.',
    [SuccessCode.ACCOUNT_RECONCILED]: 'Solde du compte rapproché.',
    [SuccessCode.ACCOUNT_ALREADY_RECONCILED]: 'Le solde du compte correspond déjà au solde réel.',
    [SuccessCode.FUND_CREATED]: 'Fonds créé.',
    [SuccessCode.FUND_UPDATED]: 'Fonds mis à jour.',
    [SuccessCode.FUND_SET_AS_DEFAULT]: 'Fonds défini par défaut.',
    [SuccessCode.FUND_ARCHIVED]: 'Fonds archivé.',
    [SuccessCode.FUND_UNARCHIVED]: 'Fonds désarchivé.',
    [SuccessCode.FUND_DELETED]: 'Fonds supprimé.',
    [SuccessCode.FUND_TRANSFER_COMPLETED]: 'Transfert entre fonds effectué.',
    [SuccessCode.FUND_DEPOSIT_COMPLETED]: 'Dépôt sur le fonds enregistré.',
    [SuccessCode.FUND_WITHDRAWAL_COMPLETED]: 'Retrait du fonds enregistré.',
    [SuccessCode.FUND_ALLOCATED]: 'Argent mis de côté dans le fonds.',
    [SuccessCode.FUND_RELEASED]: 'Argent libéré du fonds.',

    // ── Group C: transactions, collections, templates, reports, dashboard ──
    [SuccessCode.TRANSACTION_CREATED]: 'Transaction enregistrée.',
    [SuccessCode.TRANSACTION_REVERSED]: 'Transaction annulée.',
    [SuccessCode.TRANSACTION_METADATA_UPDATED]: 'Détails de la transaction mis à jour.',
    [SuccessCode.TRANSACTION_ARCHIVED]: 'Transaction archivée.',
    [SuccessCode.TRANSACTION_UNARCHIVED]: 'Transaction restaurée.',
    [SuccessCode.TRANSACTION_ATTACHMENT_UPLOADED]: 'Pièce jointe ajoutée.',
    [SuccessCode.COLLECTION_CREATED]: 'Collection créée.',
    [SuccessCode.COLLECTION_UPDATED]: 'Collection mise à jour.',
    [SuccessCode.COLLECTION_FOCUSED]: 'Collection définie comme collection active.',
    [SuccessCode.COLLECTION_ENTRIES_ADDED]: 'Transactions ajoutées à la collection.',
    [SuccessCode.COLLECTION_ENTRIES_REMOVED]: 'Transactions retirées de la collection.',
    [SuccessCode.COLLECTION_IMAGE_UPLOADED]: 'Couverture de la collection mise à jour.',
    [SuccessCode.COLLECTION_UNFOCUSED]: 'Collection retirée de la collection active.',
    [SuccessCode.COLLECTION_ARCHIVED]: 'Collection archivée.',
    [SuccessCode.COLLECTION_UNARCHIVED]: 'Collection restaurée.',
    [SuccessCode.COLLECTION_DELETED]: 'Collection supprimée.',
    [SuccessCode.TEMPLATE_CREATED]: 'Modèle créé.',
    [SuccessCode.TEMPLATE_UPDATED]: 'Modèle mis à jour.',
    [SuccessCode.TEMPLATE_ARCHIVED]: 'Modèle archivé.',
    [SuccessCode.TEMPLATE_RESTORED]: 'Modèle restauré.',
    [SuccessCode.TEMPLATE_EXECUTED]: 'Transaction enregistrée à partir du modèle.',

    // ── Group D: people, places, shared-funds, categories-tags ──
    [SuccessCode.PERSON_CREATED]: 'Contact créé.',
    [SuccessCode.PERSON_UPDATED]: 'Contact mis à jour.',
    [SuccessCode.PERSON_ARCHIVED]: 'Contact archivé.',
    [SuccessCode.PERSON_UNARCHIVED]: 'Contact restauré.',
    [SuccessCode.PERSON_DELETED]: 'Contact supprimé.',
    [SuccessCode.PERSON_IMAGE_UPLOADED]: 'Photo du contact mise à jour.',
    [SuccessCode.PERSON_LOAN_RECORDED]: 'Prêt enregistré.',
    [SuccessCode.PERSON_BORROWING_RECORDED]: 'Emprunt enregistré.',
    [SuccessCode.PERSON_REPAYMENT_RECORDED]: 'Remboursement enregistré.',
    [SuccessCode.PERSON_GIFT_RECORDED]: 'Don enregistré.',
    [SuccessCode.PERSON_DEBT_WRITTEN_OFF]: 'Dette annulée.',
    [SuccessCode.PLACE_CREATED]: 'Lieu créé.',
    [SuccessCode.PLACE_UPDATED]: 'Lieu mis à jour.',
    [SuccessCode.PLACE_ARCHIVED]: 'Lieu archivé.',
    [SuccessCode.PLACE_UNARCHIVED]: 'Lieu restauré.',
    [SuccessCode.PLACE_DELETED]: 'Lieu supprimé.',
    [SuccessCode.PLACE_IMAGE_UPLOADED]: 'Photo du lieu mise à jour.',
    [SuccessCode.SHARED_FUND_CREATED]: 'Fonds partagé créé.',
    [SuccessCode.SHARED_FUND_UPDATED]: 'Fonds partagé mis à jour.',
    [SuccessCode.SHARED_FUND_ARCHIVED]: 'Fonds partagé archivé.',
    [SuccessCode.SHARED_FUND_UNARCHIVED]: 'Fonds partagé restauré.',
    [SuccessCode.SHARED_FUND_DELETED]: 'Fonds partagé supprimé.',
    [SuccessCode.SHARED_FUND_CLOSED]: 'Fonds partagé clôturé.',
    [SuccessCode.SHARED_FUND_CANCELLED]: 'Fonds partagé annulé.',
    [SuccessCode.SHARED_FUND_CONTRIBUTION_ADDED]: 'Contribution ajoutée.',
    [SuccessCode.SHARED_FUND_WITHDRAWAL_RECORDED]: 'Retrait enregistré.',
    [SuccessCode.SHARED_FUND_CONTRIBUTION_REFUNDED]: 'Contribution remboursée.',
    [SuccessCode.SHARED_FUND_ENTRY_UPDATED]: 'Opération mise à jour.',
    [SuccessCode.SHARED_FUND_CONTRIBUTOR_RENAMED]: 'Nom du contributeur mis à jour.',
    [SuccessCode.SHARED_FUND_CONTRIBUTOR_PROMOTED]: 'Contributeur associé au contact ou au profil.',
    [SuccessCode.CATEGORY_CREATED]: 'Catégorie créée.',
    [SuccessCode.CATEGORY_UPDATED]: 'Catégorie mise à jour.',
    [SuccessCode.CATEGORY_ARCHIVED]: 'Catégorie archivée.',
    [SuccessCode.CATEGORY_UNARCHIVED]: 'Catégorie restaurée.',
    [SuccessCode.CATEGORY_DELETED]: 'Catégorie supprimée.',
    [SuccessCode.CATEGORY_SHARING_UPDATED]: 'Catégorie copiée.',
    [SuccessCode.CATEGORY_HIDDEN]: 'Catégorie masquée dans ce profil.',
    [SuccessCode.CATEGORY_SHOWN]: 'Catégorie de nouveau affichée.',
    [SuccessCode.TAG_CREATED]: 'Étiquette créée.',
    [SuccessCode.TAG_UPDATED]: 'Étiquette mise à jour.',
    [SuccessCode.TAG_ARCHIVED]: 'Étiquette archivée.',
    [SuccessCode.TAG_UNARCHIVED]: 'Étiquette restaurée.',
    [SuccessCode.TAG_DELETED]: 'Étiquette supprimée.',
    [SuccessCode.TAG_SHARING_UPDATED]: 'Étiquette copiée.',
    [SuccessCode.TAG_HIDDEN]: 'Étiquette masquée dans ce profil.',
    [SuccessCode.TAG_SHOWN]: 'Étiquette de nouveau affichée.',
  },
  email: {
    otp: {
      [OtpType.EMAIL_VERIFICATION]: {
        subject: 'Code de vérification CashBook',
        title: 'Vérifiez votre adresse e-mail',
        actionText:
          'Saisissez ce code dans CashBook pour confirmer que cette adresse e-mail est bien la vôtre.',
        notice:
          'Ce code expire dans <strong>15 minutes</strong>. Si vous n’avez pas créé de compte CashBook, ignorez cet e-mail.',
      },
      [OtpType.PASSWORD_RESET]: {
        subject: 'Code de réinitialisation du mot de passe CashBook',
        title: 'Réinitialisez votre mot de passe',
        actionText: 'Saisissez ce code dans CashBook pour choisir un nouveau mot de passe.',
        notice:
          'Ce code expire dans <strong>15 minutes</strong>. Si vous n’avez pas demandé cette réinitialisation, ignorez cet e-mail. Votre mot de passe reste inchangé.',
      },
      [OtpType.ACCOUNT_LINKING]: {
        subject: "Vérification de l'association de compte CashBook",
        title: 'Ajoutez un mot de passe à votre compte',
        actionText:
          'Saisissez ce code dans CashBook pour vous connecter aussi avec cette adresse e-mail et un mot de passe.',
        notice:
          'Ce code expire dans <strong>15 minutes</strong>. Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.',
      },
      [OtpType.PIN_RESET]: {
        subject: 'Code de réinitialisation du PIN de profil CashBook',
        title: 'Réinitialisez le PIN de votre profil',
        actionText:
          'Saisissez ce code dans CashBook pour définir un nouveau PIN pour votre profil.',
        notice:
          'Ce code expire dans <strong>15 minutes</strong>. Si vous n’avez pas demandé cette réinitialisation, ignorez cet e-mail. Votre PIN reste inchangé.',
      },
    },
    footer: 'Vous recevez cet e-mail car un code a été demandé pour cette adresse dans CashBook.',
  },
};

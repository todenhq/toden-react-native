// ---------------------------------------------------------------------------
// Fixed texts for the business steps: company details, the register check,
// key people, business documents and the applicant's role. Not customisable
// (a workflow cannot change them), but translated like every other text: each
// screen reads them through t(). Where the web SDK's catalogue has the same
// text, the key is its key.
// ---------------------------------------------------------------------------

/** Key to its English wording. */
export const BUSINESS_FIXED_TEXTS: Readonly<Record<string, string>> = {
  // Document names (config/businessSteps.ts).
  'business.documents.type.incorporationCertificate': 'Certificate of incorporation',
  'business.documents.type.memart': 'Memorandum and articles / company constitution',
  'business.documents.type.proofOfAddress': 'Proof of business address',
  'business.documents.type.taxDocument': 'Tax registration or clearance certificate',
  'business.documents.type.regulatoryLicense': 'Regulatory licence or permit',
  'business.documents.type.boardResolution': 'Board resolution',
  'business.documents.type.other': 'Other document',
  'business.documents.type.businessRegistration': 'Business registration certificate',
  'business.documents.type.goodStandingCertificate': 'Certificate of good standing',
  'business.documents.type.registryExtract': 'Official company extract or profile from the registrar',
  'business.documents.type.annualReturn': 'Latest annual return',
  'business.documents.type.registerOfDirectors': 'Register of directors',
  'business.documents.type.shareholderRegister': 'Register of shareholders',
  'business.documents.type.shareCertificate': 'Share certificate',
  'business.documents.type.uboDeclaration': 'Beneficial ownership declaration',
  'business.documents.type.powerOfAttorney': 'Power of attorney',
  'business.documents.type.authorizationLetter': 'Letter of authorisation',
  'business.documents.type.financialStatements': 'Financial statements or audited accounts',

  // Document group titles (config/businessDocumentGroups.ts).
  'business.documents.group.legalPresence': 'Legal presence',
  'business.documents.group.companyDetails': 'Company details',
  'business.documents.group.ownership': 'Ownership structure',
  'business.documents.group.representativeAuthorisation': 'Authority to represent the business',
  'business.documents.group.address': 'Business address',
  'business.documents.group.financial': 'Financial statements',
  'business.documents.group.tax': 'Tax registration',
  'business.documents.group.regulatory': 'Licences and permits',
  'business.documents.group.other': 'Other documents',

  // Registration number guidance (config/registrationHint.ts).
  'business.registration.placeholderNigeria': 'e.g. RC0000000',
  'business.registration.placeholderExample': 'e.g. {example}',
  'business.registration.placeholderGeneric': 'Enter your registration number',
  'business.registration.tipTin': 'Your tax identification number as issued by the tax authority, e.g. 01234567-0001.',
  'business.registration.tipNigeria':
    'Prefix your registration number with RC for private companies limited by shares, BN for business names, IT for incorporated trustees, LP for limited partnerships or LLP for limited liability partnerships, with no space or character between the prefix and the number, e.g. RC0000000.',
  'business.registration.errorNigeria':
    'Start with RC, BN, IT, LP or LLP followed by the number, no spaces, e.g. RC0000000.',
  'business.registration.tipGhana':
    'Your registration number from the Office of the Registrar of Companies: CS for a company, BN for a business name or PL for a public company, followed by the digits, e.g. CS043840225.',
  'business.registration.tipKenya':
    'Your registration number as it appears on your certificate of incorporation, e.g. PVT-JZUA6Z663.',
  'business.registration.tipSouthAfrica':
    'Your CIPC registration number is printed as 2011/333333/23 on your documents; enter it without the slashes, e.g. 201133333323.',
  'business.registration.tipGeneric':
    'Your official company registration number, exactly as issued by the business registry in {country}.',
  'business.registration.tipGenericThe':
    'Your official company registration number, exactly as issued by the business registry in the {country}.',

  // The verification type picker (config/business.ts, screens/BusinessRegistryPickers.tsx).
  'business.details.productLabel': 'Verification type',
  'business.product.business': 'Business verification',
  'business.product.businessAddress': 'Business Address',
  'business.product.businessFilings': 'Company Filings',
  'business.product.businessTax': 'Business + Tax ID',
  'business.product.businessTaxId': 'Tax ID',
  'business.product.businessTin': 'TIN',

  // The registration number and name (screens/BusinessNumberInputs.tsx).
  'business.details.tinLabel': 'TIN',
  'business.details.invalidRegistrationNumber': 'Enter a valid registration number.',
  'business.details.invalidTin': 'Enter a valid tin.',
  'business.details.namePlaceholder': 'Enter the registered business name',
  // The pill beside an optional field's label on every input in the SDK
  // (components/UiField.tsx OptionalTag); the web SDK's key and words.
  'business.optional': 'Optional',

  // The details step (screens/BusinessDetailsStep.tsx).
  'business.search.refused': 'Search by name is not available for this verification. Enter the registration number.',
  'business.details.checking': 'Checking…',

  // The details screen and the register check (screens/BusinessDetailsFields.tsx, BusinessCheckPanel.tsx).
  'business.contactEmail.placeholder': 'admin@company.com',
  'business.error.invalidEmail': 'Enter a valid email address.',
  'business.check.notFoundTitle': 'We could not find this business on the register',
  'business.check.notFoundBody': 'Check the registration number and try again.',
  'business.check.registerGapTitle': 'We could not find this business on the register',
  'business.check.registerGapBody':
    "You can still continue. Enter your company's details as they appear on its incorporation documents.",
  'business.check.limitTitle': 'We have stopped looking this up for now',
  'business.check.limitBody':
    'This application has searched the register several times. Check the registration number is right; your details will still be verified when you submit.',
  'business.check.unavailableTitle': 'The register is temporarily unavailable',
  'business.check.unavailableBody': 'You can continue, and we will check it shortly.',

  // Company information (screens/CompanyInfoFields.tsx).
  'business.companyInfo.address.label': 'Registered address',
  'business.companyInfo.address.placeholder': 'e.g. 12 Marina Road, Lagos',
  'business.companyInfo.email.label': 'Business email',
  'business.companyInfo.email.placeholder': 'hello@company.com',
  'business.companyInfo.phone.label': 'Business phone',
  'business.companyInfo.website.label': 'Website',
  'business.companyInfo.website.placeholder': 'company.com',
  'business.companyInfo.dateOfIncorporation.label': 'Date of incorporation',
  'business.companyInfo.dateOfIncorporation.placeholder': 'YYYY-MM-DD',
  'business.companyInfo.taxId.label': 'Tax ID',
  'business.companyInfo.taxId.placeholder': 'e.g. 01234567-0001',
  'business.companyInfo.vatNumber.label': 'VAT number',
  'business.companyInfo.vatNumber.placeholder': 'e.g. NG123456789',
  'business.companyInfo.companyType.label': 'Company type',
  'business.companyInfo.companyType.placeholder': 'e.g. Private Limited Company',
  'business.companyInfo.companyType.other': 'Other type',
  'business.companyInfo.natureOfBusiness.label': 'Nature of business',
  'business.companyInfo.natureOfBusiness.placeholder': 'What the company does',
  'business.error.invalidWebsite': 'Enter a valid website, for example company.com',

  // Search by company name (screens/BusinessSearch.tsx, BusinessSearchResults.tsx).
  'business.search.placeholder': 'Search by business name or registration number',
  'business.search.button': 'Search',
  'business.search.searching': 'Searching…',
  'business.search.noResults':
    'Nothing found under that name. Try a shorter version of it, or enter the details yourself.',
  'business.search.unavailableTitle': 'Search is unavailable',
  'business.search.unavailableBody':
    'We could not reach the company register just now. Try again, or enter the details yourself and we will check them when you submit.',
  'business.search.resultCount': '{count} results',
  'business.search.resultCountFiltered': '{shown} of {count} results',
  'business.search.filterLabel': 'Filter',
  'business.search.filterPlaceholder': 'Name or number',
  'business.search.noFilterMatch': 'Nothing here matches "{filter}". Clear the filter to see all {count}.',
  'business.search.truncated': 'Showing the first {count}. Add more of the name to narrow it down.',

  // The picked company and the registry region (screens/BusinessPickedCard.tsx, BusinessRegionField.tsx).
  'business.details.pickedLabel': 'Business',
  'business.details.pickedNamePending': 'We will confirm the name with the register',
  'business.details.change': 'Change',
  'business.search.regionLabel': 'State or region of registration',
  'business.search.regionHint':
    'Companies here are registered by state or region, not nationally. Choose the one your company was registered in so we check the right register.',
  'business.search.regionSheetTitle': 'State or region',
  'business.search.regionNotListed': "My state or region isn't listed",
  'business.search.regionFederalHint': 'Federally incorporated? Choose {name}.',

  // The Sandbox test result control (screens/BusinessSandboxToggle.tsx).
  'business.sandbox.label': 'Test result',
  'business.sandbox.verified': 'Verified',
  'business.sandbox.notFound': 'Not found',
  'business.sandbox.hint': 'Returned instead of calling the register.',

  // Roles (config/keyPeople.ts).
  'keyPeople.role.director': 'Director',
  'keyPeople.role.beneficialOwner': 'Beneficial owner (UBO)',
  'keyPeople.role.signatory': 'Signatory',
  'keyPeople.role.shareholder': 'Shareholder',
  'business.applicant.role.authorizedRepresentative': 'Authorized representative',

  // The applicant's role (screens/ApplicantRoleStep.tsx).
  'business.applicant.rolePlaceholder': 'Select your role',
  'business.applicant.roleSheetTitle': 'Your role',
  'business.applicant.nameLabel': 'Full name',
  'business.applicant.namePlaceholder': 'Enter your full name',
  'business.applicant.ownership': '{pct}% ownership',

  // The people still to verify (screens/KeyPeopleAwaitList.tsx, KeyPeopleAwaitCard.tsx, KeyPeopleAwaitStatus.ts). Headings and statuses show in capitals.
  'keyPeople.await.group.ubos': 'UBOs',
  'keyPeople.await.group.directors': 'Directors',
  'keyPeople.await.group.signatories': 'Signatories',
  'keyPeople.await.group.shareholders': 'Shareholders',
  'keyPeople.await.group.representatives': 'Representatives',
  'keyPeople.await.group.other': 'Other people',
  'keyPeople.await.status.verified': 'Verified',
  'keyPeople.await.status.submitted': 'Submitted',
  'keyPeople.await.status.failed': 'Check failed',
  'keyPeople.await.status.notNeeded': 'Not needed',
  'keyPeople.await.status.kycPending': 'KYC pending',
  'keyPeople.await.status.kybPending': 'KYB pending',
  'keyPeople.await.you': '(you)',
  'keyPeople.await.company': 'Company',
  'keyPeople.await.roleFallback': 'Key person',
  'keyPeople.await.foundInDocuments': 'Found in your company documents',
  'keyPeople.await.copyLinkFor': "Copy {name}'s verification link",
  'keyPeople.await.shareLinkFor': "Share {name}'s verification link",
  'keyPeople.await.copyLinkShort': 'Copy link',
  'keyPeople.await.copied': 'Copied',
  'keyPeople.await.share': 'Share',
  'keyPeople.form.role.label': 'Role',

  // A saved key person's card (screens/KeyPersonCard.tsx).
  'keyPeople.card.unnamedPerson': 'Unnamed person',
  'keyPeople.card.ownershipRequired': 'Ownership % required, tap to add',
  'keyPeople.card.emailRequired': 'Email required, tap to add',
  'keyPeople.card.incomplete': 'Incomplete, tap to finish',
  'keyPeople.card.ownership': '{pct}% ownership',
  'keyPeople.card.edit': 'Edit {name}',
  'keyPeople.card.documentRemoved': 'From a document you removed. Check they belong.',
  'keyPeople.card.removeFromSection': 'Remove {name} from this section',
  'keyPeople.section.quickAdd': 'Quick add from people you already entered',

  // The key-people sections (config/keyPeopleSectionDefs.ts, screens/KeyPeopleSection.tsx).
  'keyPeople.section.ubos.title': 'Beneficial owners',
  'keyPeople.section.ubos.description': 'Individuals who own {threshold}% or more of the company.',
  'keyPeople.section.shareholders.title': 'Shareholders',
  'keyPeople.section.shareholders.description': 'People or companies holding under {threshold}%.',
  'keyPeople.section.representatives.title': 'Directors & representatives',

  // The key-people step (screens/BusinessKeyPeopleStep.tsx).
  'keyPeople.hints.minimumOne': 'List at least {count} person to continue.',
  'keyPeople.hints.minimumMany': 'List at least {count} people to continue.',
  'keyPeople.hints.minimumOneProgress': 'List at least {count} person to continue ({added} of {count} added).',
  'keyPeople.hints.minimumManyProgress': 'List at least {count} people to continue ({added} of {count} added).',
  'keyPeople.limit': 'You can list up to {count} people here.',
  'keyPeople.totals.label': 'Total ownership listed',
  'keyPeople.totals.value': '{pct}%',
  'keyPeople.totals.overError': "Together the percentages can't exceed 100%, so reduce them by {over}%.",

  // The add and edit sheet (screens/KeyPersonSheet.tsx, KeyPersonKindToggle.tsx).
  'keyPeople.sheet.addUbo': 'Add a beneficial owner',
  'keyPeople.sheet.addShareholder': 'Add a shareholder',
  'keyPeople.sheet.addRepresentative': 'Add a representative',
  'keyPeople.sheet.editCompany': 'Edit company',
  'keyPeople.sheet.editPerson': 'Edit person',
  'keyPeople.sheet.close': 'Close person editor',
  'keyPeople.sheet.addCompany': 'Add company',
  'keyPeople.sheet.addPerson': 'Add person',
  'keyPeople.sheet.save': 'Save changes',
  'keyPeople.sheet.removeCompany': 'Remove this company',
  'keyPeople.sheet.removePerson': 'Remove this person',
  'keyPeople.form.ownership.combinedError': 'Combined ownership would be {total}%, over by {over}%.',
  'keyPeople.form.kind.label': 'Who is this?',
  'keyPeople.form.kind.person': 'A person',
  'keyPeople.form.kind.company': 'A company',

  // The key-person form (screens/KeyPersonForm.tsx).
  'keyPeople.form.name.labelPerson': 'Full name',
  'keyPeople.form.name.labelCompany': 'Company name',
  'keyPeople.form.name.placeholderPerson': 'e.g. Bola Owner',
  'keyPeople.form.name.placeholderCompany': 'e.g. Acme Holdings Ltd',
  'keyPeople.form.name.errorPerson': 'Enter the person’s full name.',
  'keyPeople.form.name.errorCompany': 'Enter the registered company name.',
  'keyPeople.form.title.label': 'Position or title',
  'keyPeople.form.title.placeholder': 'e.g. CFO, Board Member',
  'keyPeople.form.ownership.label': 'Ownership %',
  'keyPeople.form.ownership.errorRange': 'Enter a value between 0 and 100.',
  'keyPeople.form.ownership.uboHint': 'At {threshold}% or more, this person counts as a beneficial owner.',
  'keyPeople.form.ownership.belowThreshold': 'Below {threshold}% they will be recorded as a shareholder.',
  'keyPeople.form.ownership.required':
    'Required. The percentage decides who is a beneficial owner and must verify their identity.',
  'keyPeople.form.registrationNumber.label': 'Registration number',
  'keyPeople.form.registrationNumber.placeholder': 'e.g. RC123456',
  'keyPeople.form.country.label': 'Country',
  'keyPeople.form.country.hintCompany': '(of incorporation)',
  'keyPeople.form.country.hintPerson': '(where their ID was issued)',
  'keyPeople.form.owners.toggle': 'Add the people who own it',
  'keyPeople.form.email.label': 'Email',
  // Under a person's optional email, now that the label is plain with the
  // "Optional" pill (user decision 2026-12-11).
  'keyPeople.form.email.hintPerson': 'Used to send their verification link.',
  'keyPeople.form.email.placeholder': 'name@company.com',
  'keyPeople.form.email.invalid': 'Enter a valid email address.',
  'keyPeople.form.email.requiredHint': 'Required: this is how they receive their own verification link.',
  'keyPeople.form.corporate.kyb':
    'This company will need its own KYB verification: it receives a link to a business application of its own, where the people who own it are identified. We also screen it against sanctions lists.',
  'keyPeople.form.corporate.screening':
    'A company is never asked to verify an identity. We check it against sanctions lists, and the people who own it are reviewed separately, so list its owners above if you know them.',

  // A company's owners (screens/KeyPersonOwners.tsx).
  'keyPeople.form.owners.title': 'Who owns {company}?',
  'keyPeople.form.owners.titleUnnamed': 'Who owns this company?',
  'keyPeople.form.owners.description':
    'A company cannot verify an identity, so tell us the people behind it if you know them.',
  'keyPeople.form.owners.ownerLabel': 'Owner {number}',
  'keyPeople.form.owners.namePlaceholder': 'Full name',
  'keyPeople.form.owners.shareLabel': 'Their share',
  'keyPeople.form.owners.sharePlaceholder': 'e.g. 75',
  'keyPeople.form.owners.removeLabel': 'Remove owner {number}',
  'keyPeople.form.owners.remove': 'Remove',
  'keyPeople.form.owners.add': 'Add an owner',
  'keyPeople.form.owners.addAnother': 'Add another',

  // The UBO exemption (screens/KeyPeopleUboExemption.tsx).
  'keyPeople.exemption.label':
    'UBOs cannot be identified due to public share structures, complex trusts or nominee arrangements.',
  'keyPeople.exemption.note':
    "We will record this with the application; a senior person is still identified through the applicant's own verification.",

  // People from the company documents (screens/KeyPeopleDocumentsNote.tsx, KeyPeopleReadingScreen.tsx).
  'keyPeople.hints.keptFromRemovedOne':
    '{count} person came from a document you removed. We kept them because you had changed their details. Check they still belong.',
  'keyPeople.hints.keptFromRemovedMany':
    '{count} people came from a document you removed. We kept them because you had changed their details. Check they still belong.',
  'keyPeople.hints.readingDocuments':
    'We are reading your company documents for the people they name. You can add people now, or they will be filled in when we finish.',
  'keyPeople.hints.fromDocumentsOne':
    'We filled in {count} person from your company documents. Check the details and add their email so we can send their verification link.',
  'keyPeople.hints.fromDocumentsMany':
    "We filled in {count} people from your company documents. Check the details and add each person's email so we can send their verification link.",
  'keyPeople.hints.fromDocumentsLabel': '{title}. {body}',
  'keyPeople.reading.title': 'Reading your company documents',
  'keyPeople.reading.description':
    "We're finding the people your documents name, so you only need to check them and add their emails.",
  'keyPeople.reading.stage1': 'Looking for the directors',
  'keyPeople.reading.stage2': 'Looking for the shareholders and their stakes',
  'keyPeople.reading.stage3': 'Checking the names belong to your company',
  'keyPeople.reading.slow':
    'Long documents take a little longer. If it runs on, the list opens in a moment and the people are added when we finish.',
  'keyPeople.reading.foundOne': 'Found 1 person',
  'keyPeople.reading.foundMany': 'Found {count} people',

  // Shareholders still on their way (config/ownershipPending.ts, screens/KeyPeopleOwnershipNote.tsx).
  'keyPeople.hints.ownershipPending':
    'We are still getting the shareholders from the register. You can add them now, or they will be added when they arrive.',
  'keyPeople.await.ownershipPending':
    'Shareholders from the register are still on their way. Their invite links will appear here when they arrive.',

  // The business documents step (screens/business-documents/*).
  'business.documents.status.required': 'Required',
  'business.documents.status.optional': 'Optional',
  'business.documents.status.next': 'Next',
  'business.documents.accepts': 'Any one of these',
  'business.documents.acceptsOne': 'Upload this document',
  'business.documents.validity': 'From the last {months} months',
  'business.documents.progress': '{current} of {total}',
  'business.documents.opened': '{current} of {total}: {title}',
  'business.documents.uploaded': 'Uploaded',
  'business.documents.uploading': 'Uploading…',
  'business.documents.replace': 'Replace',
  'business.documents.remove': 'Remove',
  'business.documents.skipped': 'Skipped',
  'business.documents.change': 'Change',
  'business.documents.next': 'Next',
  'business.documents.skip': 'Skip',
  'business.documents.drop.tap': 'Tap to choose a file',
  'business.documents.errorUpload': 'Upload failed. Please check your connection and try again.',
  'business.documents.replaceLabel': 'Replace: {title}',
  'business.documents.removeLabel': 'Remove: {title}',
  'business.documents.uploadingLabel': 'Uploading…: {title}',
  'business.documents.chooseLabel': 'Tap to choose a file: {title}',
  'business.documents.previousGroupLabel': '{title}. {detail}. Change',
  'business.documents.nextGroupLabel': 'Next: {title}. {detail}',

  // The upload source sheet and file problems (screens/business-documents/DocumentSourceSheet.tsx, useBusinessDocumentAttach.ts).
  'business.documents.sourceTitle': 'Upload your document',
  'business.documents.errorNoFilePicker':
    'Choosing a file is not available in this app. Please photograph the document.',
  'business.documents.errorFileTypeChoose': 'Please choose a PDF, JPG or PNG file.',

  // A single document slot (screens/BusinessDocumentSlot.tsx).
  'business.documents.removeSlot': 'Remove {document}',
  'business.documents.uploadSlot': 'Upload {document}',

  // The ownership slider and the register wait (components/OwnershipSlider.tsx, screens/KeyPeoplePending.tsx).
  'keyPeople.form.ownership.sliderLabel': 'Ownership percentage',
  'keyPeople.pending.label': '{title}. {body}',
};

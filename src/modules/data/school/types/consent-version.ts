export type Base64File = {
	_id: string;
	schoolId: string;
	createdAt: string;
	updatedAt: string;
	filetype: string;
	filename: string;
	data: string;
};

export type ConsentType = "privacy" | "termsOfUse";

export type ConsentVersion = {
	_id: string;
	schoolId: string;
	title: string;
	consentText?: string;
	publishedAt: string;
	createdAt: string;
	updatedAt: string;
	consentTypes: ConsentType[];
	consentData: Base64File;
};

export type CreateConsentVersionPayload = {
	title: string;
	consentText?: string;
	schoolId: string;
	publishedAt: string;
	consentTypes: ConsentType[];
	consentData: string;
};

export type CreateConsentVersionResponse = Omit<ConsentVersion, "consentData"> & {
	consentDataId: string;
};

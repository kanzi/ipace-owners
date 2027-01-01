package ipace

import "time"

type joinRequest struct {
	BotField        string      `json:"bot-field"`
	Name            string      `json:"name"`
	Email           string      `json:"email"`
	Country         string      `json:"country"`
	Relationship    string      `json:"relationship"`
	Skills          stringArray `json:"skills"`
	ConsentContact  string      `json:"consent-contact"`
	ConsentNotLegal string      `json:"consent-not-legal"`
	ConsentData     string      `json:"consent-data"`
	StoryID         string      `json:"storyId"`
	Campaign        string      `json:"campaign"`
	ReaderID        string      `json:"readerId"`
}

type vehicleRequest struct {
	ID           string `json:"id"`
	VIN          string `json:"vin"`
	Registration string `json:"registration"`
	Country      string `json:"country"`
	ModelYear    string `json:"modelYear"`
	Mileage      string `json:"mileage"`
	OwnedSince   string `json:"ownedSince"`
	FirstReg     string `json:"firstReg"`
	SOH          string `json:"soh"`
	SOHDate      string `json:"sohDate"`
	SOHMileage   string `json:"sohMileage"`
	SOHSource    string `json:"sohSource"`
}

type batteryReadingRequest struct {
	ID         string `json:"id"`
	VehicleID  string `json:"vehicleId"`
	SOH        string `json:"soh"`
	SOHDate    string `json:"sohDate"`
	SOHMileage string `json:"sohMileage"`
	SOHSource  string `json:"sohSource"`
}

type preferenceRequest struct {
	Country            *string `json:"country"`
	Contact            *bool   `json:"contact"`
	AnonymisedAnalysis *bool   `json:"anonymisedAnalysis"`
	DisplayName        *string `json:"displayName"`
	WillingToHelp      *bool   `json:"willingToHelp"`
	Expertise          *string `json:"expertise"`
	PressStory         *bool   `json:"pressStory"`
	BetaTester         *bool   `json:"betaTester"`
}

type deleteRequest struct {
	ID           string `json:"id"`
	Confirmation string `json:"confirmation"`
}

type serviceEventRequest struct {
	ID                            string      `json:"id"`
	VehicleID                     string      `json:"vehicleId"`
	EventType                     string      `json:"eventType"`
	OccurredAt                    string      `json:"occurredAt"`
	Mileage                       string      `json:"mileage"`
	Title                         string      `json:"title"`
	Description                   string      `json:"description"`
	Status                        string      `json:"status"`
	Campaigns                     stringArray `json:"campaigns"`
	ServiceProviderID             string      `json:"serviceProviderId"`
	ServiceProviderName           string      `json:"serviceProviderName"`
	ServiceProviderPostcode       string      `json:"serviceProviderPostcode"`
	ServiceProviderAuthorised     *bool       `json:"serviceProviderAuthorised"`
	FinalFixAt                    string      `json:"finalFixAt"`
	CourtesyVehicleOffered        string      `json:"courtesyVehicleOffered"`
	CourtesyVehicleProvided       string      `json:"courtesyVehicleProvided"`
	PartsDelay                    string      `json:"partsDelay"`
	GoodwillPayment               *bool       `json:"goodwillPayment"`
	MilesDrivenWhilstFaulty       string      `json:"milesDrivenWhilstFaulty"`
	WarrantyCover                 string      `json:"warrantyCover"`
	DisputeStatus                 string      `json:"disputeStatus"`
	ExecutiveOfficeAcknowledgedAt string      `json:"executiveOfficeAcknowledgedAt"`
	ExecutiveOfficeRepliedAt      string      `json:"executiveOfficeRepliedAt"`
	ExecutiveOfficeOutcome        string      `json:"executiveOfficeOutcome"`
	ExecutiveOfficeSatisfied      string      `json:"executiveOfficeSatisfied"`
	JLRCaseReference              string      `json:"jlrCaseReference"`
}

type magicLinkRequest struct {
	Email string `json:"email"`
	Name  string `json:"name"`
}

type authDiagnosticRequest struct {
	LandingPath string `json:"landingPath,omitempty"`
	TraceCode   string `json:"traceCode"`
	Stage       string `json:"stage"`
	Outcome     string `json:"outcome"`
}

type contactRecord struct {
	Name    string `json:"name,omitempty" firestore:"name,omitempty"`
	Email   string `json:"email,omitempty" firestore:"email,omitempty"`
	Country string `json:"country,omitempty" firestore:"country,omitempty"`
}

type membershipRecord struct {
	Relationship  string   `json:"relationship,omitempty" firestore:"relationship,omitempty"`
	Skills        []string `json:"skills,omitempty" firestore:"skills,omitempty"`
	DisplayName   string   `json:"displayName,omitempty" firestore:"displayName,omitempty"`
	WillingToHelp bool     `json:"willingToHelp,omitempty" firestore:"willingToHelp,omitempty"`
	Expertise     string   `json:"expertise,omitempty" firestore:"expertise,omitempty"`
	PressStory    bool     `json:"pressStory,omitempty" firestore:"pressStory,omitempty"`
	BetaTester    bool     `json:"betaTester,omitempty" firestore:"betaTester,omitempty"`
}

type consentRecord struct {
	Contact            bool `json:"contact" firestore:"contact"`
	NotLegalClaim      bool `json:"notLegalClaim" firestore:"notLegalClaim"`
	AnonymisedAnalysis bool `json:"anonymisedAnalysis" firestore:"anonymisedAnalysis"`
}

type attributionRecord struct {
	StoryID  string `json:"storyId,omitempty" firestore:"storyId,omitempty"`
	Campaign string `json:"campaign,omitempty" firestore:"campaign,omitempty"`
	ReaderID string `json:"readerId,omitempty" firestore:"readerId,omitempty"`
}

type vehicleDetails struct {
	VINHash               string `json:"vinHash,omitempty" firestore:"vinHash,omitempty"`
	VINLast6              string `json:"vinLast6,omitempty" firestore:"vinLast6,omitempty"`
	Registration          string `json:"registration,omitempty" firestore:"registration,omitempty"`
	Country               string `json:"country,omitempty" firestore:"country,omitempty"`
	ModelYear             string `json:"modelYear,omitempty" firestore:"modelYear,omitempty"`
	Mileage               *int   `json:"mileage,omitempty" firestore:"mileage,omitempty"`
	OwnedSince            string `json:"ownedSince,omitempty" firestore:"ownedSince,omitempty"`
	FirstRegistrationDate string `json:"firstRegistrationDate,omitempty" firestore:"firstRegistrationDate,omitempty"`
}

type batteryDetails struct {
	StateOfHealth        *float64 `json:"stateOfHealth,omitempty" firestore:"stateOfHealth,omitempty"`
	MeasuredAt           string   `json:"measuredAt,omitempty" firestore:"measuredAt,omitempty"`
	MileageAtMeasurement *int     `json:"mileageAtMeasurement,omitempty" firestore:"mileageAtMeasurement,omitempty"`
	Source               string   `json:"source,omitempty" firestore:"source,omitempty"`
}

type reviewRecord struct {
	Status            string    `json:"status" firestore:"status"`
	VerificationLevel string    `json:"verificationLevel" firestore:"verificationLevel"`
	DeletedAt         time.Time `json:"deletedAt,omitempty" firestore:"deletedAt,omitempty"`
}

type joinRecord struct {
	ID             string            `json:"id" firestore:"id"`
	Type           string            `json:"type" firestore:"type"`
	CreatedAt      time.Time         `json:"createdAt" firestore:"createdAt"`
	UpdatedAt      time.Time         `json:"updatedAt" firestore:"updatedAt"`
	IdentityUserID string            `json:"identityUserId,omitempty" firestore:"identityUserId,omitempty"`
	UserEmailHash  string            `json:"userEmailHash" firestore:"userEmailHash"`
	Contact        contactRecord     `json:"contact" firestore:"contact"`
	Membership     membershipRecord  `json:"membership" firestore:"membership"`
	Consents       consentRecord     `json:"consents" firestore:"consents"`
	Review         reviewRecord      `json:"review" firestore:"review"`
	Attribution    attributionRecord `json:"attribution,omitempty" firestore:"attribution,omitempty"`
}

type vehicleRecord struct {
	ID             string         `json:"id" firestore:"id"`
	Type           string         `json:"type" firestore:"type"`
	CreatedAt      time.Time      `json:"createdAt" firestore:"createdAt"`
	UpdatedAt      time.Time      `json:"updatedAt" firestore:"updatedAt"`
	IdentityUserID string         `json:"identityUserId" firestore:"identityUserId"`
	UserEmailHash  string         `json:"userEmailHash,omitempty" firestore:"userEmailHash,omitempty"`
	Vehicle        vehicleDetails `json:"vehicle" firestore:"vehicle"`
	Battery        batteryDetails `json:"battery" firestore:"battery"`
	Review         reviewRecord   `json:"review" firestore:"review"`
}

type batteryReadingRecord struct {
	ID             string         `json:"id" firestore:"id"`
	Type           string         `json:"type" firestore:"type"`
	CreatedAt      time.Time      `json:"createdAt" firestore:"createdAt"`
	UpdatedAt      time.Time      `json:"updatedAt" firestore:"updatedAt"`
	IdentityUserID string         `json:"identityUserId" firestore:"identityUserId"`
	VehicleID      string         `json:"vehicleId" firestore:"vehicleId"`
	Battery        batteryDetails `json:"battery" firestore:"battery"`
	Review         reviewRecord   `json:"review" firestore:"review"`
}

type serviceEventRecord struct {
	ID                            string       `json:"id" firestore:"id"`
	Type                          string       `json:"type" firestore:"type"`
	CreatedAt                     time.Time    `json:"createdAt" firestore:"createdAt"`
	UpdatedAt                     time.Time    `json:"updatedAt" firestore:"updatedAt"`
	IdentityUserID                string       `json:"identityUserId" firestore:"identityUserId"`
	VehicleID                     string       `json:"vehicleId" firestore:"vehicleId"`
	EventType                     string       `json:"eventType" firestore:"eventType"`
	OccurredAt                    string       `json:"occurredAt" firestore:"occurredAt"`
	Mileage                       *int         `json:"mileage,omitempty" firestore:"mileage,omitempty"`
	Title                         string       `json:"title" firestore:"title"`
	Description                   string       `json:"description,omitempty" firestore:"description,omitempty"`
	Status                        string       `json:"status" firestore:"status"`
	Campaigns                     []string     `json:"campaigns,omitempty" firestore:"campaigns,omitempty"`
	ServiceProviderID             string       `json:"serviceProviderId,omitempty" firestore:"serviceProviderId,omitempty"`
	ServiceProviderName           string       `json:"serviceProviderName,omitempty" firestore:"serviceProviderName,omitempty"`
	ServiceProviderPostcode       string       `json:"serviceProviderPostcode,omitempty" firestore:"serviceProviderPostcode,omitempty"`
	ServiceProviderAuthorised     *bool        `json:"serviceProviderAuthorised,omitempty" firestore:"serviceProviderAuthorised,omitempty"`
	FinalFixAt                    string       `json:"finalFixAt,omitempty" firestore:"finalFixAt,omitempty"`
	DaysToFinalFix                *int         `json:"daysToFinalFix,omitempty" firestore:"daysToFinalFix,omitempty"`
	CourtesyVehicleOffered        string       `json:"courtesyVehicleOffered,omitempty" firestore:"courtesyVehicleOffered,omitempty"`
	CourtesyVehicleProvided       string       `json:"courtesyVehicleProvided,omitempty" firestore:"courtesyVehicleProvided,omitempty"`
	PartsDelay                    string       `json:"partsDelay,omitempty" firestore:"partsDelay,omitempty"`
	GoodwillPayment               *bool        `json:"goodwillPayment,omitempty" firestore:"goodwillPayment,omitempty"`
	MilesDrivenWhilstFaulty       *int         `json:"milesDrivenWhilstFaulty,omitempty" firestore:"milesDrivenWhilstFaulty,omitempty"`
	WarrantyCover                 string       `json:"warrantyCover,omitempty" firestore:"warrantyCover,omitempty"`
	DisputeStatus                 string       `json:"disputeStatus,omitempty" firestore:"disputeStatus,omitempty"`
	ExecutiveOfficeAcknowledgedAt string       `json:"executiveOfficeAcknowledgedAt,omitempty" firestore:"executiveOfficeAcknowledgedAt,omitempty"`
	ExecutiveOfficeRepliedAt      string       `json:"executiveOfficeRepliedAt,omitempty" firestore:"executiveOfficeRepliedAt,omitempty"`
	ExecutiveOfficeOutcome        string       `json:"executiveOfficeOutcome,omitempty" firestore:"executiveOfficeOutcome,omitempty"`
	ExecutiveOfficeSatisfied      string       `json:"executiveOfficeSatisfied,omitempty" firestore:"executiveOfficeSatisfied,omitempty"`
	JLRCaseReference              string       `json:"jlrCaseReference,omitempty" firestore:"jlrCaseReference,omitempty"`
	Review                        reviewRecord `json:"review" firestore:"review"`
}

type memberSnapshot struct {
	IdentityUserID  string                 `json:"identityUserId" firestore:"identityUserId"`
	Email           string                 `json:"email,omitempty" firestore:"email,omitempty"`
	GeneratedAt     time.Time              `json:"generatedAt" firestore:"generatedAt"`
	JoinRecords     []joinRecord           `json:"joinRecords" firestore:"joinRecords"`
	VehicleRecords  []vehicleRecord        `json:"vehicleRecords" firestore:"vehicleRecords"`
	BatteryReadings []batteryReadingRecord `json:"batteryReadings" firestore:"batteryReadings"`
	ServiceEvents   []serviceEventRecord   `json:"serviceEvents" firestore:"serviceEvents"`
}

type adminData struct {
	JoinRecords    []joinRecord    `json:"joinRecords"`
	VehicleRecords []vehicleRecord `json:"vehicleRecords"`
}

type publicDistributionBucket struct {
	Label string `json:"label"`
	Count int    `json:"count"`
}

// publicSOHCohort contains only aggregated, thresholded observations.
type publicSOHCohort struct {
	Label                string   `json:"label"`
	Count                int      `json:"count"`
	AverageReportedSOH   *float64 `json:"averageReportedSoh"`
	MedianReportedSOH    *float64 `json:"medianReportedSoh"`
	ApproxMedianAgeYears *float64 `json:"approxMedianAgeYears,omitempty"`
}

type publicStatsSnapshot struct {
	SchemaVersion            int                        `json:"schemaVersion"`
	GeneratedAt              time.Time                  `json:"generatedAt"`
	JoinedOwners             int                        `json:"joinedOwners"`
	RegisteredMembers        int                        `json:"registeredMembers"`
	OwnersContributed        int                        `json:"ownersContributed"`
	VehiclesRegistered       int                        `json:"vehiclesRegistered"`
	VehiclesWithSOH          int                        `json:"vehiclesWithSoh"`
	SOHReadings              int                        `json:"sohReadings"`
	ServiceEventsLogged      int                        `json:"serviceEventsLogged"`
	VehiclesWithRepeatSOH    int                        `json:"vehiclesWithRepeatSoh"`
	AverageReportedSOH       *float64                   `json:"averageReportedSoh,omitempty"`
	MedianReportedSOH        *float64                   `json:"medianReportedSoh,omitempty"`
	ModalReportedSOH         []float64                  `json:"modalReportedSoh"`
	SOHModeCount             int                        `json:"sohModeCount"`
	SOHByMileage             []publicSOHCohort          `json:"sohByMileage"`
	SOHByModelYear           []publicSOHCohort          `json:"sohByModelYear"`
	SOHByModelYearAndMileage []publicSOHCohort          `json:"sohByModelYearAndMileage"`
	AverageSOHChange         *float64                   `json:"averageSohChange,omitempty"`
	SOHDistribution          []publicDistributionBucket `json:"sohDistribution"`
	PublicModelYears         []publicDistributionBucket `json:"publicModelYears,omitempty"`
	ServiceTypes             []publicDistributionBucket `json:"serviceTypes"`
	FaultFixTimes            []publicDistributionBucket `json:"faultFixTimes"`
	ModelYearDistribution    []publicDistributionBucket `json:"modelYearDistribution"`
}

type stringArray []string

func (s *stringArray) UnmarshalJSON(data []byte) error {
	var one string
	if err := jsonUnmarshal(data, &one); err == nil {
		if one == "" {
			*s = nil
		} else {
			*s = []string{one}
		}
		return nil
	}

	var many []string
	if err := jsonUnmarshal(data, &many); err != nil {
		return err
	}
	*s = many
	return nil
}

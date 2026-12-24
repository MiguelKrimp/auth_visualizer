import { ValidAuthSteps } from '../AuthSteps';

export type BasicAuthSteps = ValidAuthSteps<{
  DecodeBasicHeader: {
    data: {
      header: string;
      decoded: string;
    };
  };
  LookupUserPassword: {
    data: {
      username: string;
      passwordStored: boolean;
    };
  };
  VerifyPassword: {
    data: {
      sentPassword: string;
      valid: boolean;
    };
  };
}>;

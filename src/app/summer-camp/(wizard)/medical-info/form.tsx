import MedicalInfoField from "./field";
import { MedicalPrivacyNotice } from "./privacy-notice";
import type { CamperWithMedicalInfo } from "./schema";

type CamperFormProps = {
  campersWithMedicalInfo: CamperWithMedicalInfo[];
  year: number | null;
};

export default function MedicalInfoForm({
  campersWithMedicalInfo,
  year,
}: CamperFormProps) {
  return (
    <div className="flex flex-col gap-3 items-center">
      <MedicalPrivacyNotice />
      {(campersWithMedicalInfo ?? []).map((c) => (
        <MedicalInfoField key={c.camper.id} data={c} year={year} />
      ))}
    </div>
  );
}

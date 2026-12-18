import { MILLIY_LEVELS } from "@onatili/shared";
import { useQuery } from "@tanstack/react-query";
import { Trophy } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { FullPage } from "../components/FullPage";
import { TestCard } from "../components/TestCard";
import { api } from "../lib/api";
import { useBackButton } from "../lib/hooks";
import { ListSkeleton } from "./LessonsPage";
import { Empty } from "../components/ui";

export function MocksPage() {
  const navigate = useNavigate();
  useBackButton(() => navigate("/"));
  const mocks = useQuery({ queryKey: ["mocks"], queryFn: api.mocks });

  return (
    <FullPage>
      <h1 className="px-1 text-xl font-extrabold">Mock testlar</h1>
      <p className="mb-3 px-1 text-sm text-hint">Milliy sertifikat formatidagi sinov imtihonlari</p>
      <div className="card mb-4 space-y-1.5 text-sm">
        <p className="font-bold">Imtihon formati</p>
        <p className="text-hint">45 ta topshiriq · 3 soat</p>
        <ul className="list-disc space-y-0.5 pl-5 text-hint">
          <li>1–35: test (javob variantli), matn va gʻazalga tayangan savollar</li>
          <li>36–44: javobni oʻzingiz yozasiz (a va b qismlari alohida savol boʻlib sanaladi, shuning uchun testda savollar soni 45 dan koʻp koʻrinadi)</li>
          <li>45: esse (24 ball), ustoz tekshiradi</li>
        </ul>
        <p className="pt-1 text-xs text-hint">
          Baholash rasmiy tartibda: test qismi Rasch modeli bilan: qiyinroq savol koʻproq ball beradi, maksimal 75, esse 12 bandli mezon (24 ball) bilan
          baholanib 75 ballik shkalaga oʻtkaziladi, umumiy ball — oʻrtachasi. Daraja: {MILLIY_LEVELS.map((l) => `${l.code} (${l.min}+)`).join(", ")}. Oliygohga
          kirish bali ham koʻrsatiladi.
        </p>
      </div>
      {mocks.isPending && <ListSkeleton />}
      {mocks.data?.length === 0 && <Empty Icon={Trophy} title="Hozircha mock test yoʻq" hint="Ustoz mock test qoʻshgach shu yerda chiqadi." />}
      <div className="space-y-2">
        {mocks.data?.map((t) => (
          <TestCard key={t.id} test={t} />
        ))}
      </div>
    </FullPage>
  );
}

import { STUDENT_FLAGS, formatPhone, type StudentFlag } from "@onatili/shared";
import { Card, cx, List, Row, Tag } from "@onatili/ui";
import { Link, useNavigate } from "react-router-dom";
import { useChunks } from "../../lib/chunks";
import { R } from "../../lib/routes";
import type { Person } from "../../lib/students";
import { LinkRow } from "../LinkRow";
import { FOCUS, MoreButton, PersonAvatar } from "../PanelUi";

type Props = { people: Person[]; listKey: string; onParent: (p: Person) => void };
const Flag = ({ f }: { f: StudentFlag }) => <Tag tone={STUDENT_FLAGS[f].tone}>{STUDENT_FLAGS[f].label}</Tag>;

/** Telefon: avatar, ism, guruh va eng muhim bitta belgi (qolgani oʻquvchi sahifasida) */
export function PeopleRows({ people, listKey, onParent }: Props) {
  const { shown, left, more } = useChunks(people, 60, listKey);
  return (
    <>
      <Card flush>
        <List>
          {shown.map((p) => {
            const row = {
              // Belgi yonida, tor ekranda ism siqilsa pastiga tushadi
              title: (
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="min-w-0 flex-1 basis-[136px]">
                    <span className="block break-words">{p.name}</span>
                    <span className="line-clamp-2 break-words text-ds-sm font-normal text-ds-ink2">{p.place}</span>
                  </span>
                  {p.flags[0] && <Flag f={p.flags[0]} />}
                </span>
              ),
              // Row belgi uchun 30px joy beradi, avatar 40px: qator oʻrtasida tursin
              icon: (
                <span className="-my-[5px]">
                  <PersonAvatar name={p.name} />
                </span>
              ),
            };
            return p.studentId ? (
              <LinkRow key={p.key} to={R.student(p.studentId)} {...row} />
            ) : (
              <Row key={p.key} chevron onClick={() => onParent(p)} {...row} />
            );
          })}
        </List>
      </Card>
      <MoreButton left={left} onClick={more} />
    </>
  );
}

const TH = "px-3 pb-2 pt-1 text-left text-ds-xs font-semibold text-ds-ink2 first:pl-4 last:pr-4";
const TD = "px-3 py-2.5 first:pl-4 last:pr-4";

/** Kompyuter: jadval. Butun qator bosiladi, klaviatura va yangi oyna uchun ism havola */
export function PeopleTable({ people, listKey, onParent }: Props) {
  const navigate = useNavigate();
  const { shown, left, more } = useChunks(people, 100, listKey);
  return (
    <>
      <table className="w-full table-fixed border-collapse text-[14.5px]">
        <thead>
          <tr>
            <th className={cx(TH, "w-[36%] xl:w-[32%]")}>Oʻquvchi</th>
            <th className={TH}>Guruh</th>
            <th className={cx(TH, "hidden w-[172px] xl:table-cell")}>Telefon</th>
            <th className={cx(TH, "w-[148px]")}>Eʼtibor</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((p) => (
            <tr
              key={p.key}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest("a,button") || window.getSelection()?.toString()) return;
                if (p.studentId) navigate(R.student(p.studentId));
                else onParent(p);
              }}
              className="cursor-pointer border-t border-ds-line hover:bg-ds-soft/60"
            >
              <td className={cx(TD, "break-words font-[650]")}>
                {p.studentId ? (
                  <Link to={R.student(p.studentId)} className={FOCUS}>
                    {p.name}
                  </Link>
                ) : (
                  <button type="button" onClick={() => onParent(p)} className={cx("text-left", FOCUS)}>
                    {p.name}
                  </button>
                )}
              </td>
              <td className={cx(TD, "break-words")}>{p.place}</td>
              <td className={cx(TD, "hidden whitespace-nowrap xl:table-cell")}>{p.phone ? formatPhone(p.phone) : ""}</td>
              <td className={TD}>
                <span className="flex flex-wrap gap-1">
                  {p.flags.map((f) => (
                    <Flag key={f} f={f} />
                  ))}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <MoreButton left={left} onClick={more} />
    </>
  );
}

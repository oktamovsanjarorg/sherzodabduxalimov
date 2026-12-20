import { Avatar, Dot, Note, Progress, Skeleton, Steps, Tag } from "../components/bits";
import { Button, IconButton, TextLink } from "../components/Button";
import { Card, CardHead, Hero } from "../components/layout";
import { List, Row } from "../components/List";
import { IconBars, IconBell, IconPen } from "./icons";

function Buttons() {
  return (
    <Card data-testid="kit-buttons">
      <CardHead title="Tugmalar" />
      <div className="flex flex-col gap-2">
        <Button full>Saqlash va 39 ota-onaga yuborish</Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="sec">Keyinroq</Button>
          <Button variant="danger">Oʻchirish</Button>
          <Button size="sm">Kichik</Button>
          <Button disabled>Kutilmoqda</Button>
          <IconButton label="Bildirishnomalar" fill>
            <IconBell />
            <Dot count={3} className="absolute right-0.5 top-[3px]" />
          </IconButton>
          <TextLink href="#kit">Hammasini koʻrish</TextLink>
        </div>
      </div>
    </Card>
  );
}

function Marks() {
  return (
    <Card data-testid="kit-marks">
      <CardHead title="Belgi va eslatma" right={<Tag tone="warn">2 kun qoldi</Tag>} />
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Tag>Baholandi</Tag>
          <Tag tone="bad">Kelmadi</Tag>
          <Tag tone="warn">Kutilmoqda</Tag>
          <Tag tone="mute">Qoralama</Tag>
          <Tag tone="ai">AI taxmini</Tag>
          <Dot count={12} />
        </div>
        <Note>
          <b>Internet uzildi.</b> Oxirgi koʻrilgan roʻyxat koʻrsatilyapti.
        </Note>
        <Note tone="bad">Toʻlov muddati 3 kun oldin oʻtgan.</Note>
        <Note tone="ok">350 000 soʻm qabul qilindi.</Note>
        <Steps total={3} current={2} />
        <Progress value={0.5} label="2 ta varaqdan 1 tasi yuklandi" />
        <Progress value={0.2} low label="Davomat 20%" />
      </div>
    </Card>
  );
}

function Rows() {
  return (
    <Card flush data-testid="kit-list">
      <CardHead title="Roʻyxat" className="!mb-0 px-4 pb-0.5 pt-3.5" />
      <List>
        <Row icon={<IconPen />} title="Esse" sub="Oxirgisi: 21 / 24, kecha" chevron onClick={() => undefined} />
        <Row icon={<IconBars />} title="Sinov natijasi" sub="5-sinov, 12-dekabr" value="68,4" chevron href="#kit" />
        <Row
          icon={<Avatar name="Dilnoza" className="!size-[30px] !text-[13px]" />}
          title="Dilnoza Karimova"
          sub="9-B guruh"
          value={<Tag tone="bad">Qarzdor</Tag>}
        />
        <Row title="Tanlangan qator" sub="Kompyuterda: roʻyxatdan tanlangan" selected />
      </List>
    </Card>
  );
}

function HeroDemo() {
  return (
    <Hero data-testid="kit-hero">
      <p className="text-ds-sm text-ds-on-deep">Bugungi ish</p>
      <p className="font-ds-serif text-[23px] font-semibold leading-[1.2]">Texnologiya inson muloqotini boyitadimi?</p>
      <p className="text-ds-sm text-ds-on-deep">Esse, juma kuni 18:00 gacha</p>
      <div className="mt-1 flex gap-2">
        <Button className="flex-1">Esse yozish</Button>
        <Button variant="sec">Mavzular</Button>
      </div>
    </Hero>
  );
}

function Loading() {
  return (
    <div className="flex flex-col gap-3" data-testid="kit-loading">
      <Hero className="opacity-75">
        <Skeleton className="w-2/5" />
        <Skeleton className="h-[26px] w-[85%]" />
        <Skeleton className="h-[50px]" />
      </Hero>
      <Card>
        <div className="flex flex-col gap-2.5">
          <Skeleton className="w-[35%]" />
          <Skeleton className="w-[70%]" />
          <Skeleton className="w-[55%]" />
        </div>
      </Card>
    </div>
  );
}

export function BasicsSection() {
  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      <HeroDemo />
      <Buttons />
      <Rows />
      <Marks />
      <Loading />
    </div>
  );
}

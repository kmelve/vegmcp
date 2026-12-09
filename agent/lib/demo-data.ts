// Sample data in DATEX II v3 shape, written by hand for tests and the demo
// mode. Not real traffic messages. Field layout follows the DATEX II v3
// SituationPublication schema; check against a live snapshot before launch.
const rec = (o: {
  id: string;
  type: string;
  road: string;
  roadName: string;
  place: string;
  text: string;
  lat: number;
  lon: number;
  start: string;
  end?: string;
  extra?: string;
}) => `
  <sit:situation id="${o.id}" version="1">
    <sit:overallSeverity>high</sit:overallSeverity>
    <sit:situationRecord xsi:type="sit:${o.type}" id="${o.id}_1" version="1">
      <sit:situationRecordCreationTime>2026-12-09T05:00:00+01:00</sit:situationRecordCreationTime>
      <sit:situationRecordVersionTime>2026-12-09T06:10:00+01:00</sit:situationRecordVersionTime>
      <sit:probabilityOfOccurrence>certain</sit:probabilityOfOccurrence>
      <sit:validity>
        <com:validityStatus>definedByValidityTimeSpec</com:validityStatus>
        <com:validityTimeSpecification>
          <com:overallStartTime>${o.start}</com:overallStartTime>
          ${o.end ? `<com:overallEndTime>${o.end}</com:overallEndTime>` : ""}
        </com:validityTimeSpecification>
      </sit:validity>
      <sit:generalPublicComment>
        <sit:comment><com:values><com:value lang="no">${o.text}</com:value></com:values></sit:comment>
      </sit:generalPublicComment>
      <sit:locationReference xsi:type="loc:SingleRoadLinearLocation">
        <loc:roadInformation>
          <loc:roadName>${o.roadName}</loc:roadName>
          <loc:roadNumber>${o.road}</loc:roadNumber>
        </loc:roadInformation>
        <loc:locationDescription><com:values><com:value lang="no">${o.place}</com:value></com:values></loc:locationDescription>
        <loc:pointByCoordinates><loc:pointCoordinates><loc:latitude>${o.lat}</loc:latitude><loc:longitude>${o.lon}</loc:longitude></loc:pointCoordinates></loc:pointByCoordinates>
      </sit:locationReference>
      ${o.extra ?? ""}
    </sit:situationRecord>
  </sit:situation>`;

export const DEMO_SITUATION_XML = `<?xml version="1.0" encoding="UTF-8"?>
<con:messageContainer xmlns:con="http://datex2.eu/schema/3/messageContainer" xmlns:sit="http://datex2.eu/schema/3/situation" xmlns:com="http://datex2.eu/schema/3/common" xmlns:loc="http://datex2.eu/schema/3/locationReferencing" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<con:payload xsi:type="sit:SituationPublication" lang="no" modelBaseVersion="3">
${rec({ id: "DEMO_1", type: "GeneralNetworkManagement", road: "Rv7", roadName: "Riksveg 7", place: "Rv7 Hardangervidda, mellom Haugastøl og Dyranut", text: "Kolonnekjøring på grunn av snøfokk. Neste kolonne går fra Haugastøl kl. 10:00.", lat: 60.43, lon: 7.65, start: "2026-12-09T06:00:00+01:00", end: "2026-12-09T18:00:00+01:00", extra: "<sit:generalNetworkManagementType>convoyService</sit:generalNetworkManagementType>" })}
${rec({ id: "DEMO_2", type: "RoadOrCarriagewayOrLaneManagement", road: "Fv55", roadName: "Fylkesveg 55", place: "Fv55 Sognefjellet, mellom Turtagrø og Bøverdalen", text: "Vegen er vinterstengt.", lat: 61.56, lon: 7.99, start: "2026-11-20T12:00:00+01:00", end: "2027-05-15T12:00:00+02:00", extra: "<sit:roadOrCarriagewayOrLaneManagementType>closedPermanentlyForTheWinter</sit:roadOrCarriagewayOrLaneManagementType>" })}
${rec({ id: "DEMO_3", type: "RoadOrCarriagewayOrLaneManagement", road: "E134", roadName: "Europaveg 134", place: "E134 Haukelifjell, ved Haukeliseter", text: "Vegen er stengt på grunn av sterk vind. Ny vurdering kl. 12:00.", lat: 59.81, lon: 7.2, start: "2026-12-09T04:30:00+01:00", extra: "<sit:roadOrCarriagewayOrLaneManagementType>roadClosed</sit:roadOrCarriagewayOrLaneManagementType>" })}
${rec({ id: "DEMO_4", type: "MaintenanceWorks", road: "E6", roadName: "Europaveg 6", place: "E6 Dovrefjell, ved Kongsvoll", text: "Vegarbeid. Manuell dirigering, regn med ventetid.", lat: 62.3, lon: 9.61, start: "2026-12-01T07:00:00+01:00", end: "2026-12-20T16:00:00+01:00" })}
${rec({ id: "DEMO_5", type: "WeatherRelatedRoadConditions", road: "E16", roadName: "Europaveg 16", place: "E16 Filefjell", text: "Glatt vegbane. Snødekke, kjør forsiktig.", lat: 61.17, lon: 8.22, start: "2026-12-09T05:00:00+01:00", extra: "<sit:weatherRelatedRoadConditionType>snowOnTheRoad</sit:weatherRelatedRoadConditionType>" })}
</con:payload>
</con:messageContainer>`;

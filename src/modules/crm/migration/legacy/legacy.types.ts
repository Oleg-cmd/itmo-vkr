// TypeScript types matching the legacy Connect CRM database (EAV model)

export interface LegacyEntity {
  id: number;
  name: string;
  clientKey: string;
  list: boolean | null;
  multiselect: boolean | null;
}

export interface LegacyFieldType {
  id: number;
  name: string;
  basic: boolean;
  company: boolean;
  contact: boolean;
  list: boolean;
  tx: boolean;
}

export interface LegacyEntityField {
  id: number;
  entityid: number;
  title: string;
  clientKey: string;
  istitle: boolean;
  isshown: boolean;
  issystem: boolean;
  isrequired: boolean;
  relatedentityid: number | null;
  order: number;
  fieldtypeid: number;
  entitytabid: number | null;
  createdat: Date;
  updatedat: Date;
  // joined from fieldtypes
  fieldtype_name: string | null;
}

export interface LegacyEntityRow {
  id: number;
  clientKey: string;
  order: number | null;
  entityid: number;
  createdat: Date;
  updatedat: Date;
}

export interface LegacyRowData {
  rowid: number;
  entityfieldid: number;
  value: string | null;
}

export interface LegacyRelation {
  id: number;
  clientKey: string;
  entityhostid: number;
  entityguestid: number;
  rowhostid: number;
  rowguestid: number;
}

export interface LegacyJiraCustomField {
  id: number;
  clientKey: string;
  customfieldname: string;
  entityid: number;
  entityfieldid: number | null;
}

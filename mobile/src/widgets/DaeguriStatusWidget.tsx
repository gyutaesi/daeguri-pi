import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

export interface DaeguriWidgetData {
  vehicleName: string;
  statusLabel: string;
  statusColor: `#${string}`;
  batteryPct: number;
  powerText: string;
  indoorTempText: string;
  indoorHumText: string;
  electricTempText: string;
  electricColor: `#${string}`;
  moodOn: boolean;
  guardOn: boolean;
  updatedAt: string;
}

export const DEFAULT_WIDGET_DATA: DaeguriWidgetData = {
  vehicleName: '데구리',
  statusLabel: 'DEMO',
  statusColor: '#4F8CFF',
  batteryPct: 85,
  powerText: '-114W',
  indoorTempText: '22°',
  indoorHumText: '습도 46%',
  electricTempText: '26°',
  electricColor: '#1FD17A',
  moodOn: true,
  guardOn: true,
  updatedAt: '--:--',
};

export function DaeguriStatusWidget({ data = DEFAULT_WIDGET_DATA }: { data?: DaeguriWidgetData }) {
  const batteryColor: `#${string}` =
    data.batteryPct <= 20 ? '#FF4545' : data.batteryPct <= 35 ? '#E5C138' : '#F4F5F6';

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#0E1012',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#262A30',
        padding: 14,
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
      clickAction="OPEN_APP"
    >
      {/* Header Row */}
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TextWidget
            text={data.vehicleName}
            style={{
              fontSize: 15,
              fontWeight: '700',
              color: '#F4F5F6',
              marginRight: 8,
            }}
          />
          <FlexWidget
            style={{
              backgroundColor: '#1B1F25',
              borderRadius: 10,
              paddingHorizontal: 7,
              paddingVertical: 2,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <TextWidget
              text={`● ${data.statusLabel}`}
              style={{
                fontSize: 10,
                fontWeight: '700',
                color: data.statusColor,
              }}
            />
          </FlexWidget>
        </FlexWidget>

        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: '#1A1D22',
            borderRadius: 10,
            paddingHorizontal: 8,
            paddingVertical: 4,
          }}
          clickAction="REFRESH"
        >
          <TextWidget
            text={`↻ ${data.updatedAt}`}
            style={{
              fontSize: 10,
              fontWeight: '600',
              color: '#9EA3AC',
            }}
          />
        </FlexWidget>
      </FlexWidget>

      {/* 3-Column KPI Strip */}
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          justifyContent: 'space-between',
          backgroundColor: '#16181B',
          borderRadius: 14,
          paddingVertical: 9,
          paddingHorizontal: 10,
        }}
      >
        <FlexWidget style={{ flex: 1, alignItems: 'center' }}>
          <TextWidget text="배터리" style={{ fontSize: 10, color: '#9EA3AC' }} />
          <TextWidget
            text={`${data.batteryPct}%`}
            style={{ fontSize: 19, fontWeight: '700', color: batteryColor, marginTop: 2 }}
          />
          <TextWidget text={data.powerText} style={{ fontSize: 10, color: '#7C828D' }} />
        </FlexWidget>

        <FlexWidget style={{ flex: 1, alignItems: 'center' }}>
          <TextWidget text="실내 온도" style={{ fontSize: 10, color: '#9EA3AC' }} />
          <TextWidget
            text={data.indoorTempText}
            style={{ fontSize: 19, fontWeight: '700', color: '#F4F5F6', marginTop: 2 }}
          />
          <TextWidget text={data.indoorHumText} style={{ fontSize: 10, color: '#7C828D' }} />
        </FlexWidget>

        <FlexWidget style={{ flex: 1, alignItems: 'center' }}>
          <TextWidget text="전기실" style={{ fontSize: 10, color: '#9EA3AC' }} />
          <TextWidget
            text={data.electricTempText}
            style={{ fontSize: 19, fontWeight: '700', color: data.electricColor, marginTop: 2 }}
          />
          <TextWidget text="장비실" style={{ fontSize: 10, color: '#7C828D' }} />
        </FlexWidget>
      </FlexWidget>

      {/* Quick Action Row */}
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <FlexWidget
          style={{
            flex: 1,
            backgroundColor: data.moodOn ? '#E8D8C0' : '#1B1E23',
            borderRadius: 10,
            paddingVertical: 7,
            alignItems: 'center',
            marginRight: 6,
          }}
          clickAction="TOGGLE_MOOD"
        >
          <TextWidget
            text={data.moodOn ? '무드등 ON' : '무드등 OFF'}
            style={{
              fontSize: 11,
              fontWeight: '700',
              color: data.moodOn ? '#141517' : '#B4B9C2',
            }}
          />
        </FlexWidget>

        <FlexWidget
          style={{
            flex: 1,
            backgroundColor: data.guardOn ? '#163526' : '#1B1E23',
            borderRadius: 10,
            paddingVertical: 7,
            alignItems: 'center',
            marginRight: 6,
          }}
          clickAction="TOGGLE_GUARD"
        >
          <TextWidget
            text={data.guardOn ? '방범 ON' : '방범 OFF'}
            style={{
              fontSize: 11,
              fontWeight: '700',
              color: data.guardOn ? '#1FD17A' : '#B4B9C2',
            }}
          />
        </FlexWidget>

        <FlexWidget
          style={{
            flex: 0.8,
            backgroundColor: '#1E2126',
            borderRadius: 10,
            paddingVertical: 7,
            alignItems: 'center',
          }}
          clickAction="OPEN_APP"
        >
          <TextWidget
            text="앱 열기"
            style={{
              fontSize: 11,
              fontWeight: '600',
              color: '#D5D9E0',
            }}
          />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}

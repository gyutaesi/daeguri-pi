import { CAMPINK_CHANNELS, ENTITIES, EntityMap } from '../types/ha';

export function createInitialDemoEntities(): EntityMap {
  const now = new Date().toISOString();
  return {
    // Battery (daBat600 x 2 = 1,200Ah)
    [ENTITIES.batteryTotal]: {
      entity_id: ENTITIES.batteryTotal,
      state: '84.5',
      attributes: { unit_of_measurement: '%', friendly_name: 'daBat Total Battery' },
      last_updated: now,
    },
    [ENTITIES.powerTotal]: {
      entity_id: ENTITIES.powerTotal,
      state: '-114',
      attributes: { unit_of_measurement: 'W', friendly_name: 'daBat Total Power' },
      last_updated: now,
    },
    [ENTITIES.currentTotal]: {
      entity_id: ENTITIES.currentTotal,
      state: '-8.6',
      attributes: { unit_of_measurement: 'A', friendly_name: 'daBat Total Current' },
      last_updated: now,
    },
    [ENTITIES.batteryPack1]: {
      entity_id: ENTITIES.batteryPack1,
      state: '85',
      attributes: { unit_of_measurement: '%', friendly_name: 'daBat600 Pack #1' },
      last_updated: now,
    },
    [ENTITIES.batteryPack1Voltage]: {
      entity_id: ENTITIES.batteryPack1Voltage,
      state: '13.24',
      attributes: { unit_of_measurement: 'V' },
      last_updated: now,
    },
    [ENTITIES.batteryPack1DeltaCell]: {
      entity_id: ENTITIES.batteryPack1DeltaCell,
      state: '0.004',
      attributes: { unit_of_measurement: 'V' },
      last_updated: now,
    },
    [ENTITIES.batteryPack1Temp]: {
      entity_id: ENTITIES.batteryPack1Temp,
      state: '18.2',
      attributes: { unit_of_measurement: '°C' },
      last_updated: now,
    },
    [ENTITIES.batteryPack1Charging]: {
      entity_id: ENTITIES.batteryPack1Charging,
      state: 'off',
      attributes: {},
      last_updated: now,
    },
    [ENTITIES.batteryPack2]: {
      entity_id: ENTITIES.batteryPack2,
      state: '84',
      attributes: { unit_of_measurement: '%', friendly_name: 'daBat600 Pack #2' },
      last_updated: now,
    },
    [ENTITIES.batteryPack2Voltage]: {
      entity_id: ENTITIES.batteryPack2Voltage,
      state: '13.22',
      attributes: { unit_of_measurement: 'V' },
      last_updated: now,
    },
    [ENTITIES.batteryPack2DeltaCell]: {
      entity_id: ENTITIES.batteryPack2DeltaCell,
      state: '0.005',
      attributes: { unit_of_measurement: 'V' },
      last_updated: now,
    },
    [ENTITIES.batteryPack2Temp]: {
      entity_id: ENTITIES.batteryPack2Temp,
      state: '17.9',
      attributes: { unit_of_measurement: '°C' },
      last_updated: now,
    },
    [ENTITIES.batteryPack2Charging]: {
      entity_id: ENTITIES.batteryPack2Charging,
      state: 'off',
      attributes: {},
      last_updated: now,
    },

    // Indoor Zigbee Temperature & Humidity (Living Room + Bunker)
    [ENTITIES.livingTemp]: {
      entity_id: ENTITIES.livingTemp,
      state: '20.6',
      attributes: { unit_of_measurement: '°C', friendly_name: '거실 온도' },
      last_updated: now,
    },
    [ENTITIES.livingHumidity]: {
      entity_id: ENTITIES.livingHumidity,
      state: '48',
      attributes: { unit_of_measurement: '%', friendly_name: '거실 습도' },
      last_updated: now,
    },
    [ENTITIES.bunkerTemp]: {
      entity_id: ENTITIES.bunkerTemp,
      state: '23.4',
      attributes: { unit_of_measurement: '°C', friendly_name: '벙커 온도' },
      last_updated: now,
    },
    [ENTITIES.bunkerHumidity]: {
      entity_id: ENTITIES.bunkerHumidity,
      state: '43',
      attributes: { unit_of_measurement: '%', friendly_name: '벙커 습도' },
      last_updated: now,
    },
    [ENTITIES.electricRoomTemp]: {
      entity_id: ENTITIES.electricRoomTemp,
      state: '26.4',
      attributes: { unit_of_measurement: '°C', device_class: 'temperature', friendly_name: '전기실 온도' },
      last_updated: now,
    },
    [ENTITIES.electricRoomHumidity]: {
      entity_id: ENTITIES.electricRoomHumidity,
      state: '42',
      attributes: { unit_of_measurement: '%', device_class: 'humidity', friendly_name: '전기실 습도' },
      last_updated: now,
    },
    [ENTITIES.electricRoomFan]: {
      entity_id: ENTITIES.electricRoomFan,
      state: 'off',
      attributes: { friendly_name: '전기실 환기 팬', percentage: 0 },
      last_updated: now,
    },
    [ENTITIES.electricRoomFanAuto]: {
      entity_id: ENTITIES.electricRoomFanAuto,
      state: 'on',
      attributes: { friendly_name: '전기실 팬 자동 제어' },
      last_updated: now,
    },
    [ENTITIES.electricRoomFanStartTemp]: {
      entity_id: ENTITIES.electricRoomFanStartTemp,
      state: '35',
      attributes: { unit_of_measurement: '°C', min: 25, max: 45, step: 1 },
      last_updated: now,
    },
    [ENTITIES.electricRoomFanStopTemp]: {
      entity_id: ENTITIES.electricRoomFanStopTemp,
      state: '30',
      attributes: { unit_of_measurement: '°C', min: 20, max: 42, step: 1 },
      last_updated: now,
    },

    // Campink 8-channel controls
    [ENTITIES.lightMain]: {
      entity_id: ENTITIES.lightMain,
      state: 'on',
      attributes: { friendly_name: '메인등', brightness: 204 },
      last_updated: now,
    },
    [ENTITIES.lightMood]: {
      entity_id: ENTITIES.lightMood,
      state: 'on',
      attributes: { friendly_name: '무드등', brightness: 128 },
      last_updated: now,
    },
    [ENTITIES.lightAwning]: {
      entity_id: ENTITIES.lightAwning,
      state: 'off',
      attributes: { friendly_name: '어닝등', brightness: 255 },
      last_updated: now,
    },
    [ENTITIES.switchFridge]: {
      entity_id: ENTITIES.switchFridge,
      state: 'on',
      attributes: { friendly_name: '냉장고' },
      last_updated: now,
    },
    [ENTITIES.switchWaterPump]: {
      entity_id: ENTITIES.switchWaterPump,
      state: 'off',
      attributes: { friendly_name: '물펌프' },
      last_updated: now,
    },
    [ENTITIES.switchInverter]: {
      entity_id: ENTITIES.switchInverter,
      state: 'off',
      attributes: { friendly_name: '인버터' },
      last_updated: now,
    },
    [ENTITIES.switchInverter2k]: {
      entity_id: ENTITIES.switchInverter2k,
      state: 'off',
      attributes: { friendly_name: '2K 인버터' },
      last_updated: now,
    },
    [ENTITIES.switchCigarJack]: {
      entity_id: ENTITIES.switchCigarJack,
      state: 'on',
      attributes: { friendly_name: '시거잭' },
      last_updated: now,
    },
    [ENTITIES.switchTv]: {
      entity_id: ENTITIES.switchTv,
      state: 'off',
      attributes: { friendly_name: 'TV' },
      last_updated: now,
    },

    // Eberspacher D2 CAN Monitor
    [ENTITIES.d2Connected]: {
      entity_id: ENTITIES.d2Connected,
      state: 'on',
      attributes: { friendly_name: 'D2 CAN 연결' },
      last_updated: now,
    },
    [ENTITIES.d2Heating]: {
      entity_id: ENTITIES.d2Heating,
      state: 'on',
      attributes: { friendly_name: 'D2 난방 가동' },
      last_updated: now,
    },
    [ENTITIES.d2State]: {
      entity_id: ENTITIES.d2State,
      state: 'HEATING · MEDIUM',
      attributes: { friendly_name: 'D2 상태' },
      last_updated: now,
    },
    [ENTITIES.d2Fault]: {
      entity_id: ENTITIES.d2Fault,
      state: '00 (정상)',
      attributes: { friendly_name: 'D2 고장 코드' },
      last_updated: now,
    },
    [ENTITIES.d2Command]: {
      entity_id: ENTITIES.d2Command,
      state: 'HEAT 23°C',
      attributes: { friendly_name: '컨트롤러 명령' },
      last_updated: now,
    },
    [ENTITIES.d2RoomTemp]: {
      entity_id: ENTITIES.d2RoomTemp,
      state: '21.4',
      attributes: { unit_of_measurement: '°C', friendly_name: '실내 온도' },
      last_updated: now,
    },
    [ENTITIES.d2TargetTemp]: {
      entity_id: ENTITIES.d2TargetTemp,
      state: '23',
      attributes: { unit_of_measurement: '°C', friendly_name: '목표 온도' },
      last_updated: now,
    },
    [ENTITIES.d2HeaterTemp]: {
      entity_id: ENTITIES.d2HeaterTemp,
      state: '68',
      attributes: { unit_of_measurement: '°C', friendly_name: '컨트롤러 온도' },
      last_updated: now,
    },
    [ENTITIES.d2StatusLed]: {
      entity_id: ENTITIES.d2StatusLed,
      state: 'on',
      attributes: { friendly_name: 'D2 상태 LED' },
      last_updated: now,
    },
    [ENTITIES.d2LockTimer]: {
      entity_id: ENTITIES.d2LockTimer,
      state: 'idle',
      attributes: { duration: '0:05:00', finishes_at: null, remaining: '0:05:00' },
      last_updated: now,
    },

    // Climate, Safety & CCTV
    [ENTITIES.climateAc]: {
      entity_id: ENTITIES.climateAc,
      state: 'off',
      attributes: {
        friendly_name: '에어컨',
        current_temperature: 21.4,
        temperature: 22,
        min_temp: 16,
        max_temp: 30,
        hvac_modes: ['off', 'cool', 'fan_only', 'dry'],
      },
      last_updated: now,
    },
    [ENTITIES.coAlarm]: {
      entity_id: ENTITIES.coAlarm,
      state: 'off',
      attributes: { friendly_name: 'CO 일산화탄소 경보' },
      last_updated: now,
    },
    [ENTITIES.coPpm]: {
      entity_id: ENTITIES.coPpm,
      state: '0',
      attributes: { unit_of_measurement: 'ppm', friendly_name: 'CO 농도' },
      last_updated: now,
    },
    [ENTITIES.doorContact]: {
      entity_id: ENTITIES.doorContact,
      state: 'off', // off = 자석 붙음(아웃트리거 접힘), on = 떨어짐(아웃트리거 펼쳐짐)
      attributes: { friendly_name: '아웃트리거 센서' },
      last_updated: now,
    },
    [ENTITIES.piCpuTemp]: {
      entity_id: ENTITIES.piCpuTemp,
      state: '46.2',
      attributes: { unit_of_measurement: '°C', friendly_name: '라즈베리파이 CPU 온도' },
      last_updated: now,
    },
    [ENTITIES.cameraLive]: {
      entity_id: ENTITIES.cameraLive,
      state: 'streaming',
      attributes: { friendly_name: 'CCTV 실시간' },
      last_updated: now,
    },
    [ENTITIES.cameraPower]: {
      entity_id: ENTITIES.cameraPower,
      state: 'on',
      attributes: { friendly_name: 'CCTV 전원' },
      last_updated: now,
    },
    [ENTITIES.cctvGuardMode]: {
      entity_id: ENTITIES.cctvGuardMode,
      state: 'on',
      attributes: { friendly_name: 'CCTV 방범 모드' },
      last_updated: now,
    },

    // Server, Hub, Sensor Batteries, Weather & Location
    [ENTITIES.piPowerStatus]: {
      entity_id: ENTITIES.piPowerStatus,
      state: '정상 (5.1V)',
      attributes: { friendly_name: '라즈베리파이 전원 상태' },
      last_updated: now,
    },
    [ENTITIES.controllerStatus]: {
      entity_id: ENTITIES.controllerStatus,
      state: '연결됨',
      attributes: { friendly_name: '캠핑크 컨트롤러 연결 상태' },
      last_updated: now,
    },
    [ENTITIES.wifiSignal]: {
      entity_id: ENTITIES.wifiSignal,
      state: '-54',
      attributes: { unit_of_measurement: 'dBm', friendly_name: 'Wi-Fi 신호 세기' },
      last_updated: now,
    },
    [ENTITIES.locationName]: {
      entity_id: ENTITIES.locationName,
      state: '경기도 화성시',
      attributes: { friendly_name: '현재 캠핑카 위치' },
      last_updated: now,
    },
    [ENTITIES.weatherDefault]: {
      entity_id: ENTITIES.weatherDefault,
      state: 'partlycloudy',
      attributes: { temperature: 11.4, humidity: 58, friendly_name: '야외 날씨' },
      last_updated: now,
    },
    [ENTITIES.sunNextRising]: {
      entity_id: ENTITIES.sunNextRising,
      state: '2026-12-15T07:36:00+09:00',
      attributes: {},
      last_updated: now,
    },
    [ENTITIES.sunNextSetting]: {
      entity_id: ENTITIES.sunNextSetting,
      state: '2026-12-15T17:16:00+09:00',
      attributes: {},
      last_updated: now,
    },
    [ENTITIES.coBattery]: {
      entity_id: ENTITIES.coBattery,
      state: '88',
      attributes: { unit_of_measurement: '%' },
      last_updated: now,
    },
    [ENTITIES.outriggerBattery]: {
      entity_id: ENTITIES.outriggerBattery,
      state: '76',
      attributes: { unit_of_measurement: '%' },
      last_updated: now,
    },
    [ENTITIES.livingBattery]: {
      entity_id: ENTITIES.livingBattery,
      state: '92',
      attributes: { unit_of_measurement: '%' },
      last_updated: now,
    },
    [ENTITIES.bunkerBattery]: {
      entity_id: ENTITIES.bunkerBattery,
      state: '14',
      attributes: { unit_of_measurement: '%' },
      last_updated: now,
    },
    [ENTITIES.electricRoomBattery]: {
      entity_id: ENTITIES.electricRoomBattery,
      state: '95',
      attributes: { unit_of_measurement: '%' },
      last_updated: now,
    },
    [ENTITIES.d2BotBattery]: {
      entity_id: ENTITIES.d2BotBattery,
      state: '81',
      attributes: { unit_of_measurement: '%' },
      last_updated: now,
    },
    [ENTITIES.d2FreezeGuard]: {
      entity_id: ENTITIES.d2FreezeGuard,
      state: 'off',
      attributes: { friendly_name: 'D2 보일러 동파 방지 자동화' },
      last_updated: now,
    },
    [ENTITIES.d2FreezeStartTemp]: {
      entity_id: ENTITIES.d2FreezeStartTemp,
      state: '3',
      attributes: { unit_of_measurement: '°C', min: -5, max: 10, step: 1 },
      last_updated: now,
    },
    [ENTITIES.d2FreezeStopTemp]: {
      entity_id: ENTITIES.d2FreezeStopTemp,
      state: '12',
      attributes: { unit_of_measurement: '°C', min: 5, max: 20, step: 1 },
      last_updated: now,
    },
    [ENTITIES.d2FreezeMinBattery]: {
      entity_id: ENTITIES.d2FreezeMinBattery,
      state: '30',
      attributes: { unit_of_measurement: '%', min: 20, max: 60, step: 5 },
      last_updated: now,
    },
  };
}

export function recalcDemoPower(entities: EntityMap): EntityMap {
  let watts = 11; // Pi + Zigbee + CAN monitor standby
  for (const ch of CAMPINK_CHANNELS) {
    if (entities[ch.entityId]?.state === 'on') {
      watts += ch.demoWatts;
    }
  }
  if (entities[ENTITIES.d2Heating]?.state === 'on') {
    watts += 28;
  }
  const acState = entities[ENTITIES.climateAc]?.state;
  if (acState === 'cool') watts += 540;
  else if (acState === 'dry') watts += 320;
  else if (acState === 'fan_only') watts += 45;

  const netWatts = -watts; // discharging
  const amps = Number((netWatts / 13.2).toFixed(1));
  const now = new Date().toISOString();

  return {
    ...entities,
    [ENTITIES.powerTotal]: {
      ...entities[ENTITIES.powerTotal],
      state: String(netWatts),
      last_updated: now,
    },
    [ENTITIES.currentTotal]: {
      ...entities[ENTITIES.currentTotal],
      state: String(amps),
      last_updated: now,
    },
  };
}

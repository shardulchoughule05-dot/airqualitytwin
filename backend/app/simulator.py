"""
AURA-Twin: Virtual Sensor Telemetry Simulator & Real-Time Event Dispatcher
Executes an asyncio background loop every 2 seconds, streaming simulated readings into MySQL,
firing triggers, and broadcasting updates via Server-Sent Events (SSE).
"""

import asyncio
import math
import random
import logging
import json
from datetime import datetime
from typing import Dict, List, Optional, Set, Any
from app.db import execute_non_query, execute_query

logger = logging.getLogger("aura_twin.simulator")

# Nodes baseline configurations
NODE_PROFILES = [
    {
        "node_id": "NODE-IND-01",
        "zone_id": "ZONE-IND-01",
        "name": "Industrial Sector 1",
        "base_aqi": 215,
        "base_pm25": 99.0,
        "base_pm10": 178.0,
        "base_no2": 48.0,
        "temp": 24.5,
        "hum": 62.0,
    },
    {
        "node_id": "NODE-CTR-02",
        "zone_id": "ZONE-CTR-02",
        "name": "Central City Square",
        "base_aqi": 118,
        "base_pm25": 54.0,
        "base_pm10": 98.0,
        "base_no2": 32.0,
        "temp": 26.0,
        "hum": 55.0,
    },
    {
        "node_id": "NODE-GRN-03",
        "zone_id": "ZONE-GRN-03",
        "name": "Green Valley Residency",
        "base_aqi": 48,
        "base_pm25": 22.0,
        "base_pm10": 40.0,
        "base_no2": 12.0,
        "temp": 23.0,
        "hum": 65.0,
    },
]

class TelemetrySimulator:
    def __init__(self):
        self.is_active: bool = True
        self.task: Optional[asyncio.Task] = None
        self.subscribers: Set[asyncio.Queue] = set()
        self.last_spike_info: Optional[Dict] = None
        self.last_trigger_sql: str = (
            "-- Trigger check_aqi_threshold invoked by MySQL Engine\n"
            "INSERT INTO alerts (reading_id, node_id, aqi, severity, created_at, acknowledged)\n"
            "VALUES (NEW.reading_id, NEW.node_id, NEW.aqi, IF(NEW.aqi > 300, 'critical', 'high'), NEW.recorded_at, FALSE);"
        )
        self.tick_count: int = 0

    def get_alert_threshold(self) -> int:
        """Reads dynamic alert_threshold from settings table (falls back to 200)."""
        try:
            row = execute_query(
                "SELECT setting_value FROM settings WHERE setting_key = %s",
                ("alert_threshold",),
                fetchone=True,
            )
            if row and str(row["setting_value"]).isdigit():
                return int(row["setting_value"])
        except Exception:
            pass
        return 200

    def start(self):
        """Starts the simulator background task if not already running."""
        if self.task is None or self.task.done():
            self.is_active = True
            self.task = asyncio.create_task(self._simulation_loop())
            logger.info("[Simulator] Background IoT simulation loop initiated (interval=2s).")

    def stop(self):
        """Pauses the simulator."""
        self.is_active = False
        logger.info("[Simulator] Telemetry generation paused.")

    def resume(self):
        """Resumes telemetry generation."""
        self.is_active = True
        logger.info("[Simulator] Telemetry generation resumed.")

    def toggle(self) -> bool:
        """Toggles active state."""
        self.is_active = not self.is_active
        return self.is_active

    def trigger_spike(self, target_identifier: Optional[str] = None) -> Dict:
        """
        Forces an acute pollution spike on a node to showcase the check_aqi_threshold trigger live.
        """
        # Default to Industrial or match identifier
        selected_node = NODE_PROFILES[0]
        if target_identifier:
            for p in NODE_PROFILES:
                if target_identifier in (p["node_id"], p["zone_id"], p["name"]):
                    selected_node = p
                    break

        spike_aqi = random.randint(245, 290)
        spike_pm25 = round(spike_aqi * 0.46 + random.uniform(3, 8), 1)
        spike_pm10 = round(spike_aqi * 0.82 + random.uniform(5, 12), 1)
        spike_no2 = round(45.0 + random.uniform(10, 20), 1)
        now_dt = datetime.now()

        sql = """
        INSERT INTO sensor_readings (node_id, recorded_at, pm25, pm10, no2, temperature, humidity, aqi)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
        """
        reading_id = execute_non_query(
            sql,
            (
                selected_node["node_id"],
                now_dt.strftime("%Y-%m-%d %H:%M:%S"),
                spike_pm25,
                spike_pm10,
                spike_no2,
                selected_node["temp"],
                selected_node["hum"],
                spike_aqi,
            ),
            audit_name="simulator_pollution_spike"
        )

        self.last_trigger_sql = (
            f"-- Trigger check_aqi_threshold fired on {selected_node['node_id']} (reading_id={reading_id})\n"
            f"-- NEW.aqi = {spike_aqi} > 200 => INSERT INTO alerts\n"
            f"INSERT INTO alerts (reading_id, node_id, aqi, severity, created_at, acknowledged)\n"
            f"VALUES ({reading_id}, '{selected_node['node_id']}', {spike_aqi}, 'critical', '{now_dt.strftime('%Y-%m-%d %H:%M:%S')}', FALSE);"
        )

        record = {
            "reading_id": reading_id,
            "ts": now_dt.strftime("%H:%M:%S"),
            "node": selected_node["node_id"],
            "node_name": selected_node["name"],
            "zone_id": selected_node["zone_id"],
            "pm25": spike_pm25,
            "pm10": spike_pm10,
            "no2": spike_no2,
            "aqi": spike_aqi,
            "is_spike": True,
            "alert_fired": True,
        }

        self.last_spike_info = record
        # Broadcast immediately to SSE queue
        self._broadcast_event("spike", record)
        self._broadcast_event("alert", {
            "node_id": selected_node["node_id"],
            "zone_name": selected_node["name"],
            "aqi": spike_aqi,
            "severity": "critical",
            "ts": now_dt.strftime("%H:%M:%S")
        })

        return record

    async def subscribe(self) -> asyncio.Queue:
        """Subscribes an SSE client."""
        q = asyncio.Queue()
        self.subscribers.add(q)
        return q

    def unsubscribe(self, q: asyncio.Queue):
        """Unsubscribes an SSE client."""
        self.subscribers.discard(q)

    def _broadcast_event(self, event_type: str, data: Any):
        """Pushes an SSE event payload to all connected clients."""
        payload = {"event": event_type, "data": data}
        for q in list(self.subscribers):
            try:
                q.put_nowait(payload)
            except asyncio.QueueFull:
                self.subscribers.discard(q)

    async def _simulation_loop(self):
        """Main 2-second simulation ticker."""
        while True:
            try:
                await asyncio.sleep(2.0)
                if not self.is_active:
                    continue

                self.tick_count += 1
                # Select one node per tick in round-robin fashion with smooth wave + stochastic noise
                idx = self.tick_count % len(NODE_PROFILES)
                node_profile = NODE_PROFILES[idx]

                wave = math.sin(self.tick_count * 0.35 + idx * 1.4) * (18 if idx < 2 else 10)
                drift = random.randint(-10, 10)
                aqi = max(18, min(380, int(round(node_profile["base_aqi"] + wave + drift))))
                pm25 = round(max(5.0, aqi * 0.46 + random.uniform(-3, 3)), 1)
                pm10 = round(max(10.0, aqi * 0.82 + random.uniform(-5, 5)), 1)
                no2 = round(max(4.0, node_profile["base_no2"] + wave * 0.25 + random.uniform(-3, 3)), 1)
                temp = round(node_profile["temp"] + math.sin(self.tick_count * 0.1) * 0.8 + random.uniform(-0.3, 0.3), 1)
                hum = round(max(20.0, min(95.0, node_profile["hum"] + math.cos(self.tick_count * 0.1) * 2.0 + random.uniform(-1.0, 1.0))), 1)
                now_dt = datetime.now()

                # INSERT into MySQL.
                # Notice: The BEFORE INSERT trigger trg_validate_and_calc_aqi validates inputs.
                # The AFTER INSERT trigger check_aqi_threshold will fire if aqi > 200.
                sql = """
                INSERT INTO sensor_readings (node_id, recorded_at, pm25, pm10, no2, temperature, humidity, aqi)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                """
                reading_id = execute_non_query(
                    sql,
                    (
                        node_profile["node_id"],
                        now_dt.strftime("%Y-%m-%d %H:%M:%S"),
                        pm25,
                        pm10,
                        no2,
                        temp,
                        hum,
                        aqi,
                    ),
                    audit_name="simulator_insert_reading"
                )

                reading_payload = {
                    "reading_id": reading_id,
                    "ts": now_dt.strftime("%H:%M:%S"),
                    "recorded_at": now_dt.strftime("%Y-%m-%d %H:%M:%S"),
                    "node": node_profile["node_id"],
                    "node_id": node_profile["node_id"],
                    "node_name": node_profile["name"],
                    "zone_id": node_profile["zone_id"],
                    "pm25": pm25,
                    "pm10": pm10,
                    "no2": no2,
                    "temperature": temp,
                    "humidity": hum,
                    "aqi": aqi,
                }

                self._broadcast_event("telemetry", reading_payload)

                # If threshold exceeded, notify about trigger execution
                threshold = self.get_alert_threshold()
                if aqi > threshold:
                    self.last_trigger_sql = (
                        f"-- Trigger check_aqi_threshold fired automatically (threshold={threshold})\n"
                        f"INSERT INTO alerts (reading_id, node_id, aqi, severity, created_at, acknowledged)\n"
                        f"VALUES ({reading_id}, '{node_profile['node_id']}', {aqi}, '{'critical' if aqi > max(threshold + 100, 300) else 'high'}', '{now_dt.strftime('%Y-%m-%d %H:%M:%S')}', FALSE);"
                    )
                    self._broadcast_event("alert", {
                        "reading_id": reading_id,
                        "node_id": node_profile["node_id"],
                        "zone_name": node_profile["name"],
                        "aqi": aqi,
                        "pm25": pm25,
                        "severity": "critical" if aqi > max(threshold + 100, 300) else "high",
                        "ts": now_dt.strftime("%H:%M:%S"),
                    })

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"[Simulator] Error in simulation loop: {e}", exc_info=True)
                await asyncio.sleep(2.0)

simulator_instance = TelemetrySimulator()

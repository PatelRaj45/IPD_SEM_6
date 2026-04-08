import requests
import json
import time

BASE_URL = "http://localhost:8000"

def test_health():
    print("Testing /health...")
    resp = requests.get(f"{BASE_URL}/health")
    print(f"Status: {resp.status_code}, Body: {resp.json()}")

def test_model_status():
    print("\nTesting /model/status...")
    resp = requests.get(f"{BASE_URL}/model/status")
    print(f"Status: {resp.status_code}, Body: {resp.json()}")

def test_metrics():
    print("\nTesting /metrics...")
    resp = requests.get(f"{BASE_URL}/metrics")
    print(f"Status: {resp.status_code}, Body: {resp.json()}")

def test_match():
    print("\nTesting /match...")
    payload = {
        "players": [
            {"player_id": 1, "skill": 0.8, "availability": [1, 0, 1, 1], "sport_index": 1, "zone_index": 0, "performance": 0.9, "harmony": 0.8},
            {"player_id": 2, "skill": 0.75, "availability": [1, 1, 0, 1], "sport_index": 1, "zone_index": 0, "performance": 0.8, "harmony": 0.7},
            {"player_id": 3, "skill": 0.2, "availability": [0, 1, 1, 0], "sport_index": 2, "zone_index": 1, "performance": 0.4, "harmony": 0.5},
            {"player_id": 4, "skill": 0.25, "availability": [0, 1, 1, 1], "sport_index": 2, "zone_index": 1, "performance": 0.5, "harmony": 0.6}
        ]
    }
    resp = requests.post(f"{BASE_URL}/match", json=payload)
    print(f"Status: {resp.status_code}")
    print(json.dumps(resp.json(), indent=2))

def test_train_dqn():
    print("\nTesting /train/dqn...")
    payload = {"num_episodes": 10, "reset_metrics": True}
    resp = requests.post(f"{BASE_URL}/train/dqn", json=payload)
    print(f"Status: {resp.status_code}, Body: {resp.json()}")
    
    # Wait a bit and check metrics
    print("Waiting 5 seconds for training to progress...")
    time.sleep(5)
    test_metrics()

if __name__ == "__main__":
    try:
        test_health()
        test_model_status()
        test_metrics()
        test_match()
        test_train_dqn()
    except Exception as e:
        print(f"Error: {e}")

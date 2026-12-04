#!/bin/bash
kubectl rollout history deployment myapp -n api
kubectl rollout undo deployment myapp -n api

#!/bin/bash
helm ls -n frontend
helm history frontend -n frontend
helm rollback frontend 1 -n frontend

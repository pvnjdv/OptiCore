"""
Employee Attrition Prediction - Model Comparison

Compares Logistic Regression vs Random Forest for attrition prediction.

Models:
1. Logistic Regression - Fast, interpretable, linear
2. Random Forest - Ensemble, non-linear, feature importance

Metrics:
- Accuracy, Precision, Recall, F1-score
- Confusion Matrix
- ROC-AUC Score

Usage:
    python build_attrition_models.py --csv <dataset.csv> [--output <model.pkl>]
"""

import argparse
import warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    roc_auc_score,
    confusion_matrix,
    classification_report,
)
from sklearn.model_selection import train_test_split, cross_val_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

warnings.filterwarnings("ignore")


# Feature definitions
NUMERIC_FEATURES = [
    "Attendance",
    "Experience",
    "Workload",
    "Tenure",
]

BINARY_CATEGORICAL_FEATURES = ["LeaveFrequency"]
CATEGORICAL_FEATURES = ["Department"]
TARGET = "Attrition"

# Column aliases
ALIAS_MAP = {
    "Experience": ["TotalWorkingYears"],
    "Tenure": ["YearsAtCompany"],
    "Workload": ["JobInvolvement"],
    "LeaveFrequency": ["OverTime"],
    "Attendance": ["WorkLifeBalance"],
    "PerformanceScore": ["PerformanceRating"],
}


def load_dataset(csv_path: Path) -> pd.DataFrame:
    """Load the HR dataset."""
    if not csv_path.exists():
        raise FileNotFoundError(f"Dataset not found at {csv_path}")
    return pd.read_csv(csv_path)


def _resolve_column(df: pd.DataFrame, logical_name: str) -> str:
    """Resolve column names using aliases."""
    if logical_name in df.columns:
        return logical_name
    for alias in ALIAS_MAP.get(logical_name, []):
        if alias in df.columns:
            return alias
    return ""


def prepare_data(df: pd.DataFrame):
    """Extract and prepare features and target."""
    # Resolve column names
    resolved_numeric = []
    for name in NUMERIC_FEATURES:
        resolved = _resolve_column(df, name)
        if not resolved:
            raise ValueError(f"Missing required numeric column: {name}")
        resolved_numeric.append(resolved)

    resolved_binary = []
    for name in BINARY_CATEGORICAL_FEATURES:
        resolved = _resolve_column(df, name)
        if not resolved:
            raise ValueError(f"Missing required binary column: {name}")
        resolved_binary.append(resolved)

    resolved_categorical = []
    for name in CATEGORICAL_FEATURES:
        resolved = _resolve_column(df, name)
        if not resolved:
            raise ValueError(f"Missing required categorical column: {name}")
        resolved_categorical.append(resolved)

    resolved_target = _resolve_column(df, TARGET)
    if not resolved_target:
        raise ValueError(f"Missing required target column: {TARGET}")

    # Extract features and target
    features = df[resolved_numeric + resolved_binary + resolved_categorical].copy()
    target = df[resolved_target].copy()

    # Convert target: Yes/No → 1/0
    if target.dtype == object or target.dtype == 'string':
        target = (target.astype(str).str.strip().str.upper() == 'YES').astype(int)

    # Convert numeric features to float
    for col in resolved_numeric:
        features[col] = pd.to_numeric(features[col], errors="coerce").astype(float)

    # Convert binary categorical to 0/1
    for col in resolved_binary:
        normalized = features[col].astype(str).str.strip().str.lower()
        features[col] = normalized.map({"yes": 1, "y": 1, "no": 0, "n": 0})
        features[col] = pd.to_numeric(features[col], errors="coerce")

    resolved_numeric_final = resolved_numeric + resolved_binary

    return features, target, resolved_numeric_final, resolved_categorical


def build_preprocessor(numeric_features, categorical_features) -> ColumnTransformer:
    """Build preprocessing pipeline."""
    numeric_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )

    categorical_pipeline = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ]
    )

    return ColumnTransformer(
        transformers=[
            ("num", numeric_pipeline, numeric_features),
            ("cat", categorical_pipeline, categorical_features),
        ]
    )


def print_confusion_matrix(y_true, y_pred, model_name: str):
    """Print formatted confusion matrix."""
    cm = confusion_matrix(y_true, y_pred)
    print(f"\nConfusion Matrix - {model_name}:")
    print(f"{'':30s} Predicted No | Predicted Yes")
    print(f"{'Actual No Attrition':30s}    {cm[0,0]:3d}     |    {cm[0,1]:3d}")
    print(f"{'Actual Attrition':30s}    {cm[1,0]:3d}     |    {cm[1,1]:3d}")
    print()


def evaluate_model(name, model, X_train, X_test, y_train, y_test, cv_scores=None):
    """Evaluate classification model."""
    y_train_pred = model.predict(X_train)
    y_test_pred = model.predict(X_test)
    y_test_proba = model.predict_proba(X_test)[:, 1]

    # Calculate metrics
    results = {
        "name": name,
        "train_acc": accuracy_score(y_train, y_train_pred),
        "test_acc": accuracy_score(y_test, y_test_pred),
        "test_precision": precision_score(y_test, y_test_pred),
        "test_recall": recall_score(y_test, y_test_pred),
        "test_f1": f1_score(y_test, y_test_pred),
        "test_auc": roc_auc_score(y_test, y_test_proba),
        "cv_mean": cv_scores.mean() if cv_scores is not None else None,
        "cv_std": cv_scores.std() if cv_scores is not None else None,
    }

    # Print results
    print(f"\n{'='*70}")
    print(f"📊 {name}")
    print(f"{'='*70}")
    
    print(f"Accuracy:")
    print(f"  Train: {results['train_acc']:.4f}")
    print(f"  Test:  {results['test_acc']:.4f}")
    if results['cv_mean'] is not None:
        print(f"  Cross-Val: {results['cv_mean']:.4f} ± {results['cv_std']:.4f}")
    
    print(f"\nPrecision (TP / (TP + FP)):")
    print(f"  {results['test_precision']:.4f} - Of predicted attrition, how many were correct?")
    
    print(f"\nRecall (TP / (TP + FN)):")
    print(f"  {results['test_recall']:.4f} - Of actual attrition, how many did we catch?")
    
    print(f"\nF1-Score (harmonic mean of Precision & Recall):")
    print(f"  {results['test_f1']:.4f}")
    
    print(f"\nAUC-ROC (Area Under ROC Curve):")
    print(f"  {results['test_auc']:.4f} - Overall discrimination ability (0.5=random, 1.0=perfect)")

    print_confusion_matrix(y_test, y_test_pred, name)

    return results


def print_feature_importance(model, feature_names, top_n=8):
    """Print feature importance for tree-based models."""
    if hasattr(model, 'feature_importances_'):
        print(f"\n{'='*70}")
        print(f"🎯 FEATURE IMPORTANCE - {model.__class__.__name__}")
        print(f"{'='*70}\n")
        
        importances = model.feature_importances_
        indices = np.argsort(importances)[::-1]

        for i, idx in enumerate(indices[:top_n]):
            if idx < len(feature_names):
                feat_name = feature_names[idx]
                importance = importances[idx]
                bar_length = int(importance * 50)
                bar = "█" * bar_length
                print(f"{i+1}. {feat_name:30s} {importance:7.4f}  {bar}")


def print_logistic_coefficients(model, feature_names, top_n=8):
    """Print logistic regression coefficients."""
    if hasattr(model, 'coef_'):
        print(f"\n{'='*70}")
        print(f"📈 MODEL COEFFICIENTS - Logistic Regression")
        print(f"{'='*70}\n")
        
        coefs = np.abs(model.coef_[0])
        indices = np.argsort(coefs)[::-1]

        print("Impact on Attrition (higher = more influential):\n")
        for i, idx in enumerate(indices[:top_n]):
            if idx < len(feature_names):
                feat_name = feature_names[idx]
                coef = model.coef_[0][idx]
                impact = "↑ Increases" if coef > 0 else "↓ Decreases"
                bar_length = int(abs(coef) * 30)
                bar = "█" * bar_length
                print(f"{i+1}. {feat_name:30s} {abs(coef):7.4f}  {impact:15s}  {bar}")


def save_model(model, output_path: Path, preprocessor=None):
    """Save model and preprocessor."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, output_path)
    print(f"✓ Model saved to: {output_path}")

    if preprocessor:
        preprocessor_path = output_path.parent / f"{output_path.stem}_preprocessor.pkl"
        joblib.dump(preprocessor, preprocessor_path)
        print(f"✓ Preprocessor saved to: {preprocessor_path}")


def main():
    parser = argparse.ArgumentParser(
        description="Train and compare Attrition Prediction Models"
    )
    parser.add_argument(
        "--csv",
        default="/home/sakshi/vsCode/MajorProject/backend/datasets/Employee-Attrition.csv",
        help="Path to the HR dataset CSV",
    )
    parser.add_argument(
        "--output",
        default="/home/sakshi/vsCode/MajorProject/backend/models/attrition_best_model.pkl",
        help="Output path for the best trained model",
    )
    parser.add_argument(
        "--test-size",
        type=float,
        default=0.2,
        help="Test split ratio",
    )
    parser.add_argument(
        "--random-state",
        type=int,
        default=42,
        help="Random seed for reproducibility",
    )
    args = parser.parse_args()

    # Load and prepare data
    print("Loading and preparing data...")
    df = load_dataset(Path(args.csv))
    X, y, resolved_numeric_final, resolved_categorical = prepare_data(df)

    # Check class distribution
    class_dist = y.value_counts()
    print(f"✓ Class distribution:")
    print(f"  No Attrition (0): {class_dist.get(0, 0):4d} employees ({(class_dist.get(0, 0)/len(y)*100):5.1f}%)")
    print(f"  Attrition (1):    {class_dist.get(1, 0):4d} employees ({(class_dist.get(1, 0)/len(y)*100):5.1f}%)")

    # Train-test split
    X_train, X_test, y_train, y_test = train_test_split(
        X, y,
        test_size=args.test_size,
        random_state=args.random_state,
        stratify=y,
    )

    # Build preprocessor
    preprocessor = build_preprocessor(resolved_numeric_final, resolved_categorical)
    X_train_processed = preprocessor.fit_transform(X_train)
    X_test_processed = preprocessor.transform(X_test)

    print(f"✓ Data preprocessing complete")
    print(f"  Train samples: {X_train_processed.shape[0]}")
    print(f"  Test samples:  {X_test_processed.shape[0]}")
    print(f"  Features:      {X_train_processed.shape[1]}")

    # Train models
    print("\n" + "="*70)
    print("TRAINING MODELS")
    print("="*70)

    results = []

    # 1. Logistic Regression
    print("\n1️⃣ Logistic Regression...")
    lr_model = LogisticRegression(
        max_iter=1000,
        random_state=args.random_state,
        class_weight='balanced',
    )
    lr_model.fit(X_train_processed, y_train)
    cv_scores_lr = cross_val_score(lr_model, X_train_processed, y_train, cv=5, scoring='f1')
    results.append(evaluate_model("Logistic Regression", lr_model, X_train_processed, X_test_processed, y_train, y_test, cv_scores_lr))

    # 2. Random Forest
    print("\n2️⃣ Random Forest...")
    rf_model = RandomForestClassifier(
        n_estimators=100,
        max_depth=10,
        min_samples_split=10,
        min_samples_leaf=5,
        random_state=args.random_state,
        n_jobs=-1,
        class_weight='balanced',
    )
    rf_model.fit(X_train_processed, y_train)
    cv_scores_rf = cross_val_score(rf_model, X_train_processed, y_train, cv=5, scoring='f1')
    results.append(evaluate_model("Random Forest", rf_model, X_train_processed, X_test_processed, y_train, y_test, cv_scores_rf))

    # Model comparison
    print("\n" + "="*70)
    print("MODEL COMPARISON")
    print("="*70)
    print(f"\n{'Model':<25} {'Accuracy':<12} {'Precision':<12} {'Recall':<12} {'F1-Score':<12} {'AUC-ROC':<12}")
    print("-"*70)
    for result in results:
        print(f"{result['name']:<25} {result['test_acc']:<12.4f} {result['test_precision']:<12.4f} {result['test_recall']:<12.4f} {result['test_f1']:<12.4f} {result['test_auc']:<12.4f}")

    # Select best model (highest F1 score)
    best_result = max(results, key=lambda x: x['test_f1'])
    best_model = lr_model if best_result['name'] == "Logistic Regression" else rf_model

    print(f"\n✅ BEST MODEL: {best_result['name']}")
    print(f"   Test Accuracy: {best_result['test_acc']:.4f}")
    print(f"   Test F1-Score: {best_result['test_f1']:.4f}")

    # Feature importance/coefficients
    feature_names = resolved_numeric_final + resolved_categorical
    if isinstance(best_model, RandomForestClassifier):
        print_feature_importance(best_model, feature_names)
    else:
        print_logistic_coefficients(best_model, feature_names)

    # Save best model
    print("\n" + "="*70)
    print("SAVING BEST MODEL")
    print("="*70)
    save_model(best_model, Path(args.output), preprocessor)

    print("\n" + "="*70)
    print("✓ MODEL TRAINING COMPLETE")
    print("="*70)
    print("""
💡 INTERPRETATION GUIDE:

Accuracy:  Overall correctness (but can be misleading with imbalanced data)
Precision: Of employees flagged as at-risk, how many actually left?
Recall:    Of employees who left, how many did we identify?
F1-Score:  Balanced measure of precision and recall
AUC-ROC:   Model's ability to distinguish between classes (0.5 = random, 1.0 = perfect)

Use Recall if you want to catch most at-risk employees (even with false positives)
Use Precision if you want high-confidence predictions for targeted interventions
    """)


if __name__ == "__main__":
    main()
